// Day and Night. Every value that differs is blended by one number, k: 0 is day, 1 is night.
// At k = 0 everything is exactly as it was before Night existed.
// The outside lamps are a short list worked out in the shader: real lamps would slow down every surface, by day too.
import * as THREE from 'three';
import { facade, heights as H, floors, plot, site, streetLamps } from './house.js';
import { v3 } from './build/builder.js';

export const uNight = { value: 0 };
const WARM = new THREE.Color(1, 0.66, 0.38); // about 3000 K

// ---------- outside lamps ----------
// kind 0: wall light shining up and down, 1: downwards, 2: all round, 3: light falling out of a window
const lamps = [], levelOf = (id) => H.plinth + floors.find((f) => f.id === id).level;
const lamp = (x, y, z, power, kind, dir = [0, -1]) => lamps.push({ at: v3(x, y, z), power, dir: v3(dir[0], dir[1], 0), kind });
for (const l of facade.lights) { const o = (l.out || 0) + 0.55; lamp(l.x + l.dir[0] * o, l.y + l.dir[1] * o, levelOf(l.floor) + l.z, 9, 0, l.dir); }
for (const x of facade.downlights) lamp(x, -2.02, levelOf('first') - H.slab - 0.15, 9, 1);
const B = site.boundary, posts = [plot.x0 + B.postW / 2, plot.x1 - B.postW / 2].map((x) => [x, plot.y0 + B.postW / 2]);
for (const [x, y] of posts) lamp(x, y, B.postH + 0.75, 7, 2);
for (const [x, y] of streetLamps) lamp(x, y - 3, 14, 150, 1);
lamp(5, 0.2, H.plinth + 4, 26, 3); lamp(18.4, 0.2, H.plinth + 5, 9, 3); lamp(6, 0.2, levelOf('first') + 4, 22, 3);

// The lamps never move, so their light is worked out once, when Night is first used, into two small 3D tables:
// direction and strength of the light at each point. A pixel then needs one look-up however many lamps there are.
const near = { min: new THREE.Vector3(-1, 0, -0.3), n: [104, 102, 6], step: [0.25, 0.25, 0.36] };    // just in front of the facade, fine
const wide = { min: new THREE.Vector3(-34, -1.5, -8), n: [94, 27, 56], step: [1, 1, 1] };           // the plot and the street, coarse
const sizeOf = (v) => new THREE.Vector3(...v.n.map((c, i) => c * v.step[i]));
export const outdoorUniforms = { uNight, uOutWarm: { value: WARM }, uOutNear: { value: null }, uOutWide: { value: null } };
const smooth = THREE.MathUtils.smoothstep;
function lightAt(x, y, z, list, out) {
  out.fill(0);
  for (const { at, power, dir, kind } of list) {
    let lx = at.x - x, ly = at.y - y, lz = at.z - z; const d2 = lx * lx + ly * ly + lz * lz, r2 = power * 40;
    if (d2 >= r2) continue;
    const d = Math.sqrt(d2) || 1e-3; lx /= d; ly /= d; lz /= d;
    const back = -(lx * dir.x + lz * dir.z), e = 1 - d2 / r2;
    const lobe = kind === 0 ? (0.05 + smooth(Math.abs(ly), 0.5, 0.97)) * smooth(back, -0.75, -0.05) : kind === 1 ? smooth(ly, 0.25, 0.95) : kind === 3 ? smooth(back, 0, 0.8) : 1;
    const k = power * lobe * e * e / (d2 + 1); out[0] += lx * k; out[1] += ly * k; out[2] += lz * k; out[3] += k;
  }
}
function table(v, list) {
  const [a, b, c] = v.n, data = new Uint16Array(a * b * c * 4), o = [0, 0, 0, 0], half = THREE.DataUtils.toHalfFloat;
  for (let k = 0, i = 0; k < c; k++) for (let j = 0; j < b; j++) for (let h = 0; h < a; h++, i += 4) {
    if (v === wide && (h === 0 || h === a - 1 || k === c - 1 || j === b - 1)) continue; // dark rim, so nothing smears beyond the table
    lightAt(v.min.x + (h + 0.5) * v.step[0], v.min.y + (j + 0.5) * v.step[1], v.min.z + (k + 0.5) * v.step[2], list, o);
    for (let q = 0; q < 4; q++) data[i + q] = half(o[q]);
  }
  const t = new THREE.Data3DTexture(data, a, b, c); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
export function prepareOutside(renderer) {
  if (outdoorUniforms.uOutNear.value) return;
  const low = lamps.filter((l) => l.at.y < L2);
  outdoorUniforms.uOutNear.value = table(near, low); outdoorUniforms.uOutWide.value = table(wide, low);
  renderer.initTexture(outdoorUniforms.uOutNear.value); renderer.initTexture(outdoorUniforms.uOutWide.value);
}
const L2 = levelOf('terrace') - H.slab, top = lamps.find((l) => l.at.y >= L2);
const g3 = (v) => `vec3( ${v.x.toFixed(3)}, ${v.y.toFixed(3)}, ${v.z.toFixed(3)} )`;
export const OUTDOOR = /* glsl */`
uniform float uNight;
uniform vec3 uOutWarm;
uniform highp sampler3D uOutNear, uOutWide;
vec3 outsideLamps( vec3 p, vec3 n ) {
  vec4 s = vec4( 0.0 );
  if ( p.y > ${L2.toFixed(2)} && p.z < -4.0 ) { // the one lamp on the terrace
    vec3 l = ${g3(top.at)} - p; float d2 = dot( l, l ), e = max( 0.0, 1.0 - d2 / ${(top.power * 40).toFixed(1)} ); l *= inversesqrt( d2 );
    float k = ${top.power.toFixed(1)} * ( 0.05 + smoothstep( 0.5, 0.97, abs( l.y ) ) ) * smoothstep( -0.75, -0.05, - dot( l, ${g3(top.dir)} ) ) * e * e / ( d2 + 1.0 );
    s = vec4( l * k, k );
  } else {
    vec3 a = ( p - ${g3(near.min)} ) / ${g3(sizeOf(near))};
    if ( all( greaterThan( a, vec3( 0.0 ) ) ) && all( lessThan( a, vec3( 1.0 ) ) ) ) s = texture( uOutNear, a );
    else { a = ( p - ${g3(wide.min)} ) / ${g3(sizeOf(wide))}; if ( a.z > 0.0 ) s = texture( uOutWide, a ); }
  }
  return uOutWarm * uNight * ( 0.9 * max( 0.0, dot( n, s.xyz ) ) + 0.1 * s.w );
}
`;

// ---------- everything that changes with k ----------
const mix = THREE.MathUtils.lerp;
function dome() {
  const g = new THREE.Group(); g.name = 'night sky';
  const moon = new THREE.Vector3(-38, 52, 56).normalize();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: { uNight, uMoon: { value: moon } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 uMoon; uniform float uNight;
      void main() {
        vec3 d = normalize( vDir ); float up = clamp( d.y, 0.0, 1.0 ), m = dot( d, uMoon );
        vec3 c = mix( vec3( 0.030, 0.052, 0.115 ), vec3( 0.0075, 0.016, 0.050 ), pow( up, 0.55 ) );
        c += vec3( 0.05, 0.065, 0.10 ) * pow( max( m, 0.0 ), 60.0 ) + vec3( 0.75, 0.80, 0.86 ) * smoothstep( 0.99965, 0.99975, m );
        c += ( fract( sin( dot( gl_FragCoord.xy, vec2( 12.99, 78.23 ) ) ) * 43758.5 ) - 0.5 ) * 0.0012; // hides bands in the gradient
        gl_FragColor = vec4( c, uNight );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -20;
  const n = 420, p = new Float32Array(n * 3), c = new Float32Array(n * 3); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { const a = r() * 6.283, y = 0.06 + r() * 0.94, q = Math.sqrt(1 - y * y), b = 0.12 + r() ** 4 * 0.75; p.set([Math.cos(a) * q * 590, y * 590, Math.sin(a) * q * 590], i * 3); c.set([b * 0.9, b * 0.95, b], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3)); sg.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  stars.renderOrder = -19;
  g.add(sky, stars); for (const o of g.children) o.frustumCulled = false;
  return { g, stars };
}

// Street lamps and gate lanterns. They fade in with the night, so Day keeps its look.
function fixtures() {
  const dark = new THREE.MeshBasicMaterial({ color: '#0a0d14', transparent: true, opacity: 0 }), lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.15, 0.7), transparent: true, opacity: 0 });
  const g = new THREE.Group(); g.name = 'night lamps';
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.copy(v3(x, y, z)); m.name = 'glow'; g.add(m); };
  const halo = [];
  for (const [x, y] of streetLamps) {
    add(new THREE.CylinderGeometry(0.12, 0.2, 14.6, 10), dark, x, y, 7); add(new THREE.BoxGeometry(0.14, 0.14, 3.6), dark, x, y - 1.7, 14.25);
    add(new THREE.BoxGeometry(0.55, 0.16, 1.5), dark, x, y - 3, 14.2); add(new THREE.BoxGeometry(0.42, 0.06, 1.25), lit, x, y - 3, 14.09); halo.push([x, y - 3, 14, 3]);
  }
  for (const [x, y] of posts) {
    add(new THREE.BoxGeometry(0.5, 0.08, 0.5), dark, x, y, B.postH + 0.2); add(new THREE.BoxGeometry(0.36, 0.6, 0.36), lit, x, y, B.postH + 0.54); add(new THREE.BoxGeometry(0.5, 0.08, 0.5), dark, x, y, B.postH + 0.88);
    halo.push([x, y, B.postH + 0.54, 1.7]);
  }
  const N = 64, d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { const q = Math.hypot(i % N - 31.5, (i / N | 0) - 31.5) / 31.5, a = Math.max(0, 1 - q) ** 2 * Math.exp(-3 * q) * 255; d.set([a, a, a, 255], i * 4); }
  const map = new THREE.DataTexture(d, N, N); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  const haze = new THREE.SpriteMaterial({ map, color: new THREE.Color(0.5, 0.31, 0.15), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  for (const [x, y, z, s] of halo) { const p = new THREE.Sprite(haze); p.position.copy(v3(x, y, z)); p.scale.setScalar(s); p.name = 'glow'; g.add(p); }
  return { g, mats: [dark, lit, haze] };
}

export function makeNight({ scene, sun, hemi, materials: M, indoor, windows, roomLight }) {
  const sky = dome(), fix = fixtures(); scene.add(sky.g, fix.g);
  const C = (a, b) => ({ a: new THREE.Color(a), b: b.isColor ? b : new THREE.Color(b) });
  const daySky = scene.background, day = { sun: sun.intensity, hemi: hemi.intensity, env: scene.environmentIntensity };
  const colors = [[sun.color, C(sun.color, '#8fb2ff')], [hemi.color, C(hemi.color, '#6f8fd6')], [hemi.groundColor, C(hemi.groundColor, '#2a3350')], [scene.fog.color, C(scene.fog.color, new THREE.Color(0.030, 0.052, 0.115))],
    [indoor.uLampColor.value, C(indoor.uLampColor.value, new THREE.Color(1, 0.68, 0.41))], [indoor.uDaylight.value, C(indoor.uDaylight.value, '#7f9be0')]];
  const glows = [[M.lamp, 3.2], [M.ceilingLamp, 2.2], [M.shade, 0.8]].map(([m, n]) => [m, m.emissiveIntensity, n]);
  const faders = [[sky.stars.material, 1], [M.glow, 0.4], [windows, 1], [fix.mats[0], 1], [fix.mats[1], 1], [fix.mats[2], 0.9]];
  return {
    // The sky stays centred on the viewer
    follow(camera) { sky.g.position.copy(camera.position); },
    set(t) {
      const k = t * t * (3 - 2 * t), on = k > 0;
      uNight.value = k;
      sun.intensity = mix(day.sun, 0.34, k); hemi.intensity = mix(day.hemi, 0.27, k); scene.environmentIntensity = mix(day.env, 0.022, k);
      for (const [c, { a, b }] of colors) c.lerpColors(a, b, k);
      indoor.uDayPower.value = mix(1, 0.03, k); indoor.uLampPower.value = mix(1, 1.0, k); indoor.uLampFill.value = mix(0.3, 0.14, k);
      for (const [m, a, b] of glows) m.emissiveIntensity = mix(a, b, k);
      for (const [m, a, b] of roomLight.glows) m.emissiveIntensity = mix(a, b, k);
      for (const [m, o] of faders) { m.opacity = o * k; m.visible = on; }
      scene.background = k === 1 ? null : daySky; // fully covered by the night sky
      sky.g.visible = fix.g.visible = on;
    },
  };
}
