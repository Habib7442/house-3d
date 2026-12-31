import * as THREE from 'three';
import * as T from './textures.js';
import { lightIndoors, lightOutdoors } from './indoor.js';

const m = (color, roughness = 0.85, o) => new THREE.MeshStandardMaterial({ color, roughness, shadowSide: THREE.DoubleSide, ...o });

export function makeMaterials() {
  const plaster = T.plaster(), teak = T.teak(), weave = T.weave();
  const cloth = (c) => m(c, 0.95, weave);
  const all = {
    wall: m('#ffffff', 0.92, plaster),
    stair: m('#d8cdb9'),
    stone: m('#ffffff', 0.9, T.stone()),
    teak: m('#ffffff', 0.55, teak),
    teakDark: m('#a98f7c', 0.7, teak),      // recess behind the wood battens
    plinth: m('#8d857a', 0.8),
    coping: m('#cdbfa6', 0.75),
    tile: m('#ffffff', 0.7, T.outdoorTile()),
    frame: m('#17181a', 0.45, { metalness: 0.3 }),
    metal: m('#2c2c2e', 0.4, { metalness: 0.5 }),
    brass: m('#b08a4a', 0.35, { metalness: 0.8 }),
    glass: m('#9fb6bb', 0.04, { transparent: true, opacity: 0.32, metalness: 0.35, depthWrite: false }),
    lamp: m('#fff2dc', 0.5, { emissive: '#ffbe73', emissiveIntensity: 0 }),
    paving: m('#ffffff', 0.92, T.pavers()),
    yard: m('#b9b2a4', 0.95, plaster),
    ground: m('#ffffff', 1, T.grass()),
    road: m('#ffffff', 0.95, T.asphalt()),
    kerb: m('#b9b6ae', 0.95),
    line: m('#e8e6df', 0.9),
    soil: m('#4c3a2b', 1),
    pot: m('#5a5650', 0.8),
    bark: m('#7a6650', 0.95),
    leaf: m('#ffffff', 0.85, { side: THREE.DoubleSide }),
    plain: m('#ffffff', 0.95, { vertexColors: true }), // neighbouring houses and trees
    carPaint: m('#9fa6ab', 0.3, { metalness: 0.45, side: THREE.DoubleSide, shadowSide: THREE.BackSide }),
    carTrim: m('#1a1b1d', 0.6, { side: THREE.DoubleSide, shadowSide: THREE.BackSide }),
    carGlass: m('#0e1316', 0.05, { metalness: 0.5, side: THREE.DoubleSide, shadowSide: THREE.BackSide }),
    plate: m('#dcdcd6', 0.6),
    tyre: m('#18181a', 0.9),
    rim: m('#b9bcbf', 0.35, { metalness: 0.8 }),
    headlight: m('#e6ecef', 0.08, { metalness: 0.35, side: THREE.DoubleSide, shadowSide: THREE.BackSide }),
    tail: m('#8e1512', 0.2, { side: THREE.DoubleSide, shadowSide: THREE.BackSide }),
    glow: new THREE.MeshBasicMaterial({ color: '#ffb566', map: T.glow(), transparent: true, opacity: 0, visible: false, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
    // Inside
    tileIn: m('#efe5d6', 0.22, T.vitrified()),
    bathTile: m('#eeebe6', 0.4, T.stoneTile()),
    skirting: m('#b7a58a', 0.5),
    offwhite: m('#ece6d9', 0.38),
    white: m('#f4f3ef', 0.4),
    ceramic: m('#f7f6f2', 0.14, { side: THREE.DoubleSide }),
    ceramicIn: m('#dcdcd8', 0.12),
    granite: m('#17171a', 0.14),
    niche: m('#54453a', 0.7),
    steel: m('#b9bcbf', 0.3, { metalness: 0.75 }),
    screen: m('#08090b', 0.1),
    mirror: m('#dfe6e6', 0.04, { metalness: 1 }),
    fabric: cloth('#8f8b84'), fabricWarm: cloth('#a8835f'), linen: cloth('#e6ddcb'), bedding: cloth('#fbf8f1'), cushion: cloth('#c08a3c'),
    blanketBlue: cloth('#5f7686'), blanketGreen: cloth('#77826a'), blanketRust: cloth('#a5644a'),
    rug: cloth('#a39a8a'), rugWarm: cloth('#a98768'), curtain: cloth('#cfc2aa'),
    wicker: cloth('#a57e4f'), plastic: m('#7f98a3', 0.5), bookA: m('#8a4b38', 0.8), bookB: m('#3f5865', 0.8), bookC: m('#d9cba9', 0.8),
    shade: m('#f3e6cf', 0.9, { emissive: '#ffcf96', emissiveIntensity: 0.35 }),
    ceilingLamp: m('#fff6e6', 0.5, { emissive: '#ffe2b8', emissiveIntensity: 1.1 }),
  };
  // Everything that can be seen in a room gets the indoor light
  const outside = ['paving', 'yard', 'ground', 'road', 'kerb', 'line', 'plain', 'carPaint', 'carTrim', 'carGlass', 'plate', 'tyre', 'rim', 'headlight', 'tail', 'glow', 'stone', 'coping', 'plinth', 'bark'];
  for (const [k, v] of Object.entries(all)) if (!outside.includes(k)) lightIndoors(v, k === 'glass'); else if (k !== 'glow') lightOutdoors(v);
  return all;
}
