// Loads the rooms made in Blender (tools/room). Their daylight, bounced light and shadows are already
// in the lightmaps, so these surfaces ignore the live lights and cost very little to draw.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { bakedRooms } from '../baked.js';
import { floors, heights as H } from '../house.js';

const RANGE = 1.5;       // must match RANGE in tools/room/build.py
export const roomLight = { exposure: { value: 6.2 } };
const C = THREE.ShaderChunk;

// Live lights off
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.lastIndexOf(b); if (i < 0 || j < i) throw new Error('three.js shader changed'); return s.slice(0, i) + s.slice(j); };
const BEGIN = cut(C.lights_fragment_begin, '#if ( NUM_POINT_LIGHTS > 0 )', '#if defined( RE_IndirectDiffuse )')
  .replace(/vec3 irradiance = [^;]+;/, 'vec3 irradiance = vec3( 0.0 );').replace(/#if defined\( USE_LIGHT_PROBES \)[\s\S]*?#endif/, '').replace(/#if \( NUM_HEMI_LIGHTS > 0 \)[\s\S]*?#pragma unroll_loop_end\s*#endif/, '');
const MAPS = C.lights_fragment_maps
  .replace('irradiance += getIBLIrradiance( geometryNormal );', '')
  .replace('irradiance += lightMapIrradiance;', `
    // Bumps too fine for the lightmap: lean the light towards the windows
    vec3 facing = inverseTransformDirection( geometryNormal, viewMatrix ) - inverseTransformDirection( nonPerturbedNormal, viewMatrix );
    lightMapIrradiance *= uExposure * clamp( 1.0 + 0.9 * dot( facing, vec3( -0.25, 0.55, 0.8 ) ), 0.35, 1.8 );
    irradiance += lightMapIrradiance;`)
  .replace('#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )', `
    #ifndef USE_LIGHTMAP
      irradiance += uFlat * uExposure * ( 0.8 + 0.35 * inverseTransformDirection( geometryNormal, viewMatrix ).z );
    #endif
    // Dark corners reflect less
    float open = clamp( dot( irradiance, vec3( 0.333 ) ) / ( 1.1 * uExposure ), 0.12, 1.0 );
    #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )`)
  .replace('radiance += iblRadiance;', 'radiance += iblRadiance * open * uExposure;');
// Reflections line up with the real walls and windows of the room, not with something far away
const ENV = C.envmap_physical_pars_fragment.replace('vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec,', `
      vec3 t0 = ( uBoxMax - vRoomPos ) / reflectVec, t1 = ( uBoxMin - vRoomPos ) / reflectVec, tm = max( t0, t1 );
      reflectVec = normalize( vRoomPos + reflectVec * max( 0.0, min( tm.x, min( tm.y, tm.z ) ) ) - uBoxEye );
      vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec,`);

function useBaked(m, box, flat = 0.25) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uExposure: roomLight.exposure, uFlat: { value: new THREE.Color(1, 0.98, 0.94).multiplyScalar(flat) }, uBoxMin: { value: box.min }, uBoxMax: { value: box.max }, uBoxEye: { value: box.eye } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoomPos;').replace('#include <project_vertex>', '#include <project_vertex>\nvRoomPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoomPos;\nuniform vec3 uFlat, uBoxMin, uBoxMax, uBoxEye;\nuniform float uExposure;')
      .replace('#include <envmap_physical_pars_fragment>', ENV).replace('#include <lights_fragment_begin>', BEGIN).replace('#include <lights_fragment_maps>', MAPS);
  };
  m.customProgramCacheKey = () => 'baked';
  return m;
}

// The baked room a point (three.js coordinates) is in
export const roomAround = (p) => bakedRooms.find((b) => { const f = floors.find((q) => q.id === b.floor), z = b.zone, h = p.y - H.plinth - f.level; return h > 0 && h < H.floorToFloor && p.x > z.x0 && p.x < z.x1 && -p.z > z.y0 && -p.z < z.y1; });

// Returns a promise of the meshes added, so clicks on the floor can find them
export async function loadRooms(root, renderer, onProgress) {
  const draco = new DRACOLoader().setDecoderPath('/draco/'), gltf = new GLTFLoader().setDRACOLoader(draco), tl = new THREE.TextureLoader(), added = [];
  for (const b of bakedRooms) {
    const f = floors.find((q) => q.id === b.floor), base = H.plinth + f.level;
    const [scene, hdr] = await Promise.all([gltf.loadAsync(b.glb, onProgress), new HDRLoader().loadAsync(`${b.lightmaps}view.hdr`)]);
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(hdr).texture; pm.dispose(); hdr.dispose();
    const z = b.zone, box = { min: new THREE.Vector3(z.x0 + 0.7, base, -z.y1 + 0.2), max: new THREE.Vector3(z.x1 - 0.2, base + 10, -z.y0 - 0.7), eye: new THREE.Vector3((z.x0 + z.x1) / 2, base + 5, -11) };
    const g = scene.scene, meshes = [], maps = {}; g.name = b.id; g.position.y = base;
    g.traverse((o) => o.isMesh && meshes.push(o));
    let wood = null;
    await Promise.all(meshes.map(async (o) => {
      const part = o.parent === g ? o.name : o.parent.name; // a part with several materials becomes a group
      maps[part] ||= tl.loadAsync(`${b.lightmaps}${part}.webp`).then((t) => { t.flipY = false; t.channel = 1; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; });
      if (o.material.name === 'teak') wood = o.material;
      const m = useBaked(o.material.clone(), box);
      m.lightMap = await maps[part]; m.lightMapIntensity = Math.PI * RANGE; m.envMap = env; m.envMapIntensity = 1; m.side = /leaves|linen/.test(m.name) ? THREE.DoubleSide : THREE.FrontSide;
      if (m.map) m.map.anisotropy = 4;
      o.material = m; o.castShadow = o.receiveShadow = false;
    }));
    // Door leaves move, so they get the same wood with even light instead of a lightmap
    const leaf = useBaked(wood.clone(), box); leaf.envMap = env; leaf.side = THREE.FrontSide;
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (leaf[k]) { leaf[k] = leaf[k].clone(); leaf[k].repeat.set(1 / 3.28, 1 / 3.28); leaf[k].rotation = Math.PI / 2; leaf[k].needsUpdate = true; }
    for (const id of b.doors) { const d = root.getObjectByName(id); d?.children.forEach((m) => { if (m.name === 'teak') m.material = leaf; }); }
    const lit = useBaked(leaf.clone(), box, 0.55); // beside the big window, so brighter
    const main = root.getObjectByName(b.mainDoor)?.children.find((m) => m.name === 'teak');
    if (main) { // new wood on the room side only
      const q = new THREE.Box3().setFromBufferAttribute(main.geometry.attributes.position), w = q.max.x - q.min.x, h = q.max.y - q.min.y, p = new THREE.PlaneGeometry(w, h).rotateY(Math.PI);
      const uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
      const face = new THREE.Mesh(p, lit); face.position.set((q.min.x + q.max.x) / 2, (q.min.y + q.max.y) / 2, q.min.z - 0.006); face.name = 'panel'; main.parent.add(face);
    }
    root.add(g); g.updateMatrixWorld(true); g.traverse((o) => { o.matrixAutoUpdate = false; });
    added.push(...meshes);
  }
  draco.dispose();
  return added;
}
