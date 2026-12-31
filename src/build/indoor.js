// Light inside the rooms. Real lamps in every room would be too slow for phones and would shine
// through walls, so each point looks up which room it faces and is lit only by that room's lamps.
// A second small map darkens corners and the floor under furniture.
import * as THREE from 'three';
import { ceilingLights, clearRect, floors, heights as H, stairs } from '../house.js';
import { OUTDOOR, outdoorUniforms } from '../night.js';

const NX = 24, NY = 36, S = 4, MAX = 4; // plan size in feet, samples per foot, lamps per zone
const W = NX * S, HT = NY * S * floors.length;

export const indoor = {
  uRooms: { value: null }, uShade: { value: null }, uLamps: { value: [] },
  uLampPower: { value: 1 },                             // 0 off, 1 on (Stage 5)
  uLampColor: { value: new THREE.Color('#ffdfb8') },
  uDaylight: { value: new THREE.Color('#fff6ea') },     // light that comes in from windows
  uDayPower: { value: 1 },
  uLampFill: { value: 0.3 },                            // share of the lamp light that is even everywhere
};

export function bakeIndoor(solids) {
  // Rooms that are open to each other share one zone
  const zones = [], zoneOf = {};
  for (const f of floors) for (const r of f.rooms) {
    if (r.open) continue;
    const link = f.openEdges.find((e) => e.includes(r.id) && e.some((q) => q !== r.id && zoneOf[q] !== undefined));
    if (link) zoneOf[r.id] = zoneOf[link.find((q) => q !== r.id && zoneOf[q] !== undefined)];
    else { zoneOf[r.id] = zones.length; zones.push([]); }
  }
  const lampsIn = (f, r) => ceilingLights.filter((l) => l.floor === f.id && l.x >= r.x0 && l.x < r.x1 && l.y >= r.y0 && l.y < r.y1);
  for (const f of floors) for (const r of f.rooms) if (!r.open) for (const l of lampsIn(f, r)) {
    const c = clearRect(f, r);
    zones[zoneOf[r.id]].push({ l, f, area: (c.x1 - c.x0) * (c.y1 - c.y0) / lampsIn(f, r).length });
  }
  const list = [];
  for (const z of zones) {
    // Big zones: neighbouring lamps are merged down to the limit
    while (z.length > MAX) {
      let best = null;
      for (let i = 0; i < z.length; i++) for (let j = i + 1; j < z.length; j++) { const d = Math.hypot(z[i].l.x - z[j].l.x, z[i].l.y - z[j].l.y); if (!best || d < best[0]) best = [d, i, j]; }
      const [, i, j] = best, a = z[i], c = z[j];
      z[i] = { f: a.f, area: a.area + c.area, l: { ...a.l, x: (a.l.x + c.l.x) / 2, y: (a.l.y + c.l.y) / 2, hang: a.l.hang || c.l.hang } }; z.splice(j, 1);
    }
    for (let k = 0; k < MAX; k++) {
      const q = z[k];
      list.push(q ? new THREE.Vector4(q.l.x, H.plinth + q.f.level + (q.l.low ? H.stairRoom : 10) - (q.l.hang ? q.l.hang / 2 : 0.5), -q.l.y, 6 + q.area * 0.5) : new THREE.Vector4(0, 0, 0, 0));
    }
  }
  indoor.uLamps.value = list;

  const id = new Uint8Array(W * HT), shade = new Uint8Array(W * HT * 2);
  floors.forEach((f, k) => {
    const base = H.plinth + f.level;
    const hitWall = f.walls.filter((w) => w.kind !== 'parapet');
    const low = solids.filter((s) => (s.box || s.soft) && s.furniture && s.floor === f.id && s.z0 - base < 0.7 && s.z1 - base > 0.12);
    for (let j = 0; j < NY * S; j++) for (let i = 0; i < W; i++) {
      const x = (i + 0.5) / S, y = (j + 0.5) / S, n = (k * NY * S + j) * W + i;
      const r = f.rooms.find((q) => !q.open && x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1);
      id[n] = r ? zoneOf[r.id] + 1 : 0;
      const dist = (l, reach) => { let d = reach; for (const s of l) { const dx = Math.max(s.x0 - x, 0, x - s.x1), dy = Math.max(s.y0 - y, 0, y - s.y1); if (dx < d && dy < d) d = Math.min(d, Math.hypot(dx, dy)); } return d / reach; };
      shade[n * 2] = 255 * dist(hitWall, 2);
      shade[n * 2 + 1] = 255 * dist(low, 0.9);
    }
  });
  const tex = (data, format, filter) => { const t = new THREE.DataTexture(data, W, HT, format); t.minFilter = t.magFilter = filter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  indoor.uRooms.value = tex(id, THREE.RedFormat, THREE.NearestFilter);
  indoor.uShade.value = tex(shade, THREE.RGFormat, THREE.LinearFilter);
  return { zones: zones.length };
}

const FUNCS = /* glsl */`
varying vec3 vHousePos;
uniform sampler2D uRooms, uShade;
uniform vec4 uLamps[LAMPS];
uniform float uLampPower, uDayPower, uLampFill;
uniform vec3 uLampColor, uDaylight;
vec2 houseUV( vec3 p, float level ) { return vec2( p.x / ${NX}.0, ( clamp( -p.z, 0.02, ${NY - 0.02} ) / ${NY}.0 + level ) / ${floors.length}.0 ); }
`;
const LIGHT = /* glsl */`
{
  vec3 hn = inverseTransformDirection( nonPerturbedNormal, viewMatrix );
  vec3 hb = inverseTransformDirection( normal, viewMatrix );
  vec3 q = vHousePos + hn * 0.3; // step off the surface into the room it faces
  float up = q.y - ${H.plinth.toFixed(4)};
  float level = floor( up / ${H.floorToFloor.toFixed(2)} );
  float room = 0.0;
  if ( q.x > 0.0 && q.x < ${NX}.0 && q.z < 0.0 && q.z > -${NY}.0 && level > -0.5 && level < ${floors.length - 0.5} && up < ${(floors[2].level + H.stairRoom).toFixed(2)} )
    room = floor( texture2D( uRooms, houseUV( q, level ) ).r * 255.0 + 0.5 );
  if ( room > 0.5 ) {
    float h = up - level * ${H.floorToFloor.toFixed(2)};
    vec2 shade = texture2D( uShade, houseUV( vHousePos + hn * 1.0, level ) ).rg;
    float flatness = abs( hn.y );
    float ao = mix( 0.72, 1.0, smoothstep( 0.0, mix( 0.5, 0.9, flatness ), shade.r ) );
    // The stairwell runs through all floors, so it has no skirting or ceiling corners to darken
    bool well = q.x > 14.0 && -q.z > ${stairs.slabCut.y0.toFixed(3)} && -q.z < ${stairs.slabCut.y1.toFixed(3)};
    if ( ! well ) ao *= mix( mix( 0.8, 1.0, smoothstep( -0.2, 1.4, h ) ) * mix( 1.0, 0.86, smoothstep( 8.4, 10.0, h ) ), 1.0, flatness );
    if ( hn.y > 0.8 && h < 0.42 ) ao *= mix( 0.5, 1.0, smoothstep( 0.0, 1.0, texture2D( uShade, houseUV( vHousePos, level ) ).g ) );
    // Sky light is mostly blocked by the walls
    reflectedLight.indirectDiffuse *= 0.2 * ao;
    reflectedLight.indirectSpecular *= 0.35 * ao * ( 0.35 + 0.65 * uDayPower );
    vec3 light = uDaylight * uDayPower * 0.5 + uLampColor * uLampPower * uLampFill;
    light *= 0.88 + 0.12 * hb.y;
    vec3 view = normalize( cameraPosition - vHousePos );
    vec3 shine = vec3( 0.0 );
    int first = int( room - 0.5 ) * ${MAX};
    for ( int i = 0; i < ${MAX}; i ++ ) {
      vec4 lamp = uLamps[ first + i ];
      if ( lamp.w <= 0.0 ) break;
      vec3 l = lamp.xyz - vHousePos;
      float d2 = dot( l, l );
      l *= inversesqrt( d2 );
      float e = lamp.w * uLampPower / ( d2 + 22.0 );
      light += uLampColor * e * max( 0.0, dot( hb, l ) * 0.85 + 0.15 );
      float a = max( 0.05, material.roughness * material.roughness );
      float s = max( 0.0, dot( hb, normalize( l + view ) ) ), k = s * s * ( a * a - 1.0 ) + 1.0;
      shine += uLampColor * e * min( 6.0, a * a / ( k * k ) * 0.25 ) * max( 0.0, dot( hb, l ) );
    }
    reflectedLight.indirectDiffuse += light * ao * material.diffuseContribution;
    reflectedLight.indirectSpecular += shine * material.specularColorBlended;
    if ( material.metalness > 0.5 ) { // mirrors and steel: a plain picture of a room, floor below and ceiling above
      vec3 r = reflect( -view, hb );
      float wall = 0.5 + 0.12 * sin( r.x * 5.0 + 1.0 ) * sin( r.z * 4.0 );
      vec3 seen = mix( vec3( 0.42, 0.36, 0.28 ), vec3( wall * 1.1, wall * 1.04, wall * 0.94 ), smoothstep( -0.32, -0.22, r.y ) );
      seen = mix( seen, vec3( 0.72, 0.69, 0.63 ), smoothstep( 0.3, 0.38, r.y ) );
      reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * 0.4 + seen * light * 0.75 * material.specularColorBlended;
    }
    #ifdef NIGHT_GLASS
    reflectedLight.indirectDiffuse *= 1.0 - 0.92 * uNight; // clear glass, so the night outside stays dark blue
    if ( uNight > 0.0 && all( greaterThan( vHousePos, uGlassMin - 1.0 ) ) && all( lessThan( vHousePos, uGlassMax + 1.0 ) ) ) { // the lit room, faint in its own windows
      vec3 r = reflect( -view, hn ), p = clamp( vHousePos, uGlassMin + 0.01, uGlassMax - 0.01 );
      vec3 t = max( ( uGlassMax - p ) / r, ( uGlassMin - p ) / r );
      r = p + r * min( t.x, min( t.y, t.z ) ) - uGlassEye;
      reflectedLight.indirectSpecular += textureLod( uGlassEnv, r, 0.5 ).rgb * uGlassGain * uNight * ( 0.22 + 0.78 * pow( 1.0 - max( 0.0, dot( hn, view ) ), 4.0 ) );
    }
    #endif
  } else if ( uNight > 0.0 ) {
    reflectedLight.indirectDiffuse += outsideLamps( vHousePos, normalize( mix( hn, hb, 0.4 ) ) ) * material.diffuseContribution;
  }
}
`;

const vertex = (s) => s.replace('#include <common>', '#include <common>\nvarying vec3 vHousePos;')
  .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 housePos = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          housePos = instanceMatrix * housePos;
        #endif
        vHousePos = ( modelMatrix * housePos ).xyz;`);

// Things that are never in a room: only the outside lamps at night
export function lightOutdoors(material) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, outdoorUniforms);
    s.vertexShader = vertex(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vHousePos;\n${OUTDOOR}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if ( uNight > 0.0 ) reflectedLight.indirectDiffuse += outsideLamps( vHousePos, inverseTransformDirection( normal, viewMatrix ) ) * material.diffuseContribution;`);
  };
  material.customProgramCacheKey = () => 'outdoor';
  return material;
}

// What the windows of the baked room reflect at night (filled in by room.js)
export const nightGlass = { uGlassEnv: { value: null }, uGlassGain: { value: 0 }, uGlassMin: { value: new THREE.Vector3() }, uGlassMax: { value: new THREE.Vector3() }, uGlassEye: { value: new THREE.Vector3() } };
const GLASS = 'uniform samplerCube uGlassEnv; uniform float uGlassGain; uniform vec3 uGlassMin, uGlassMax, uGlassEye;';

export function lightIndoors(material, glass) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, indoor, outdoorUniforms, glass && nightGlass);
    s.vertexShader = vertex(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n#define LAMPS ${Math.max(1, indoor.uLamps.value.length)}\n${glass ? `#define NIGHT_GLASS\n${GLASS}` : ''}\n${FUNCS}${OUTDOOR}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${LIGHT}`);
  };
  material.customProgramCacheKey = () => (glass ? 'indoor glass' : 'indoor');
  return material;
}
