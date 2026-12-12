import * as THREE from 'three';
import { noise2, fbm } from '../util/math.js';

/** Carte de normales calculée à partir d'une fonction de hauteur répétable. */
function normalMap(size, height, strength, repeat) {
  const h = new Float32Array(size * size), d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height(x / size, y / size);
  const at = (x, y) => h[((y + size) % size) * size + (x + size) % size];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y - 1) - at(x, y + 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    d[i] = (dx / l * .5 + .5) * 255; d[i + 1] = (dy / l * .5 + .5) * 255; d[i + 2] = (1 / l * .5 + .5) * 255; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const tile = (f, x, y, s) => { // bruit raccordable
  const a = f(x * s, y * s), b = f((x - 1) * s, y * s), c = f(x * s, (y - 1) * s), e = f((x - 1) * s, (y - 1) * s);
  return (a * (1 - x) + b * x) * (1 - y) + (c * (1 - x) + e * x) * y;
};
const cache = {};
export const textures = {
  /** feutre de laine : fibres emmêlées + trame légère */
  felt: () => cache.felt ||= normalMap(256, (x, y) => tile((a, b) => fbm(a, b, 3), x, y, 46) * .9 + tile(noise2, x, y, 9) * .5 + .10 * Math.sin(x * Math.PI * 2 * 64) * Math.sin(y * Math.PI * 2 * 64), 3.2, [7, 5]),
  bark: () => cache.bark ||= normalMap(128, (x, y) => tile((a, b) => fbm(a * 3, b * .5, 3), x, y, 12), 3, [2, 3]),
  leaf: () => cache.leaf ||= normalMap(128, (x, y) => -Math.exp(-((x - .5) ** 2) * 900) - .4 * Math.exp(-((((y + Math.abs(x - .5) * .9) * 7) % 1 - .5) ** 2) * 40), 2.2, [1, 1]),
};

/** Fondu par tramage : pas de tri de transparence, pas de « fantôme » visible à travers l'objet. */
export function fadeable(mat, fade) {
  mat.onBeforeCompile = s => {
    s.uniforms.uFade = fade;
    s.fragmentShader = 'uniform float uFade;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
       if (uFade < .999 && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))) >= uFade) discard;`);
  };
  mat.customProgramCacheKey = () => 'fade'; return mat;
}
export const mats = {
  cloth: (color, fade) => fadeable(new THREE.MeshPhysicalMaterial({ color, roughness: .92, metalness: 0, normalMap: textures.felt(), normalScale: new THREE.Vector2(1.15, 1.15), sheen: .45, sheenRoughness: .5, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xff6a50), .25), side: THREE.DoubleSide, envMapIntensity: .32 }), fade),
  gold: fade => fadeable(new THREE.MeshPhysicalMaterial({ color: 0xf0b552, metalness: 1, roughness: .2, clearcoat: .4, clearcoatRoughness: .15, envMapIntensity: 1.5 }), fade),
  gloss: (color, fade, rough = .16) => fadeable(new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: 0, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: .9 }), fade),
  matte: (color, fade, rough = .95) => fadeable(new THREE.MeshStandardMaterial({ color, roughness: rough, envMapIntensity: .5 }), fade),
  lens: fade => fadeable(new THREE.MeshPhysicalMaterial({ color: 0xdfeaff, transparent: true, opacity: .13, roughness: .02, metalness: 0, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide }), fade),
};
