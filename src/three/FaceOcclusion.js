import * as THREE from 'three';

/**
 * « Tête invisible » : écrit la profondeur sans écrire de couleur, pour que l'arrière du bonnet, les branches
 * des lunettes et les cheveux passent derrière la tête.
 * Visage = maillage des 468 points réellement suivis. Crâne et cou = volumes approximatifs
 * (une webcam ne donne pas de reconstruction 3D complète de la tête).
 */
export class FaceOcclusion extends THREE.Group {
  constructor(face, pose) {
    super();
    const depth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(pose.local, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setIndex(new THREE.BufferAttribute(face.index, 1));
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(face.nrm), 3));
    const mask = new THREE.Mesh(this.geometry, depth); mask.position.z = -.02;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), depth);
    skull.scale.set(.485, .58, .58); skull.position.set(0, .27, -.36);
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), depth);
    jaw.scale.set(.42, .42, .42); jaw.position.set(0, -.12, -.3);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(.27, .36, 1.1, 24), depth); neck.position.set(0, -.95, -.38);
    // Ombres douces reçues par la peau (bord du bonnet, lunettes).
    this.shadow = new THREE.Mesh(this.geometry, new THREE.ShadowMaterial({
      opacity: .34, transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false,
    }));
    this.shadow.receiveShadow = true;
    mask.renderOrder = skull.renderOrder = jaw.renderOrder = neck.renderOrder = -40; this.shadow.renderOrder = -45;
    for (const m of [mask, skull, jaw, neck, this.shadow]) m.frustumCulled = false;
    this.add(mask, skull, jaw, neck, this.shadow);
    this._frame = 0;
  }
  update() { this.geometry.attributes.position.needsUpdate = true; }
}
