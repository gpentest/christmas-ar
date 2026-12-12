import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fadeable } from './Materials.js';

/**
 * Modèles d'artistes (.glb) déclarés dans assets/models/models.json.
 * Ils remplacent à la demande la création en code correspondante ; si un fichier manque, la création en code reste en place.
 */
export class ModelLoader {
  constructor(base = 'assets/models/') { this.base = base; this.list = []; this.loaded = new Map(); }
  async manifest() { try { const r = await fetch(this.base + 'models.json'); if (r.ok) this.list = (await r.json()).models.filter(m => m.enabled !== false); } catch { /* facultatif */ } return this.list; }
  forSlot(slot) { return this.list.filter(m => m.slot === slot); }
  async load(id, fade) {
    if (this.loaded.has(id)) return this.loaded.get(id);
    const def = this.list.find(m => m.id === id); if (!def) throw new Error('Modèle inconnu');
    const r = await fetch(this.base + def.file); if (!r.ok) throw new Error(`Modèle 3D introuvable : ${def.file}`);
    const gltf = await new GLTFLoader().parseAsync(await r.arrayBuffer(), this.base), root = gltf.scene, hide = new Set((def.hide || []).map(n => n.replaceAll('.', '')));
    root.traverse(o => { if (o.isMesh) { if (hide.has(o.name.replaceAll('.', ''))) o.visible = false; o.castShadow = def.slot !== 'glasses' && !o.material.transparent; fadeable(o.material, fade); o.material.envMapIntensity = 1.2; } });
    const p = { width: 1, pivot: [.5, .5, .5], position: [0, 0, 0], rotation: [0, 0, 0], ...def.pose }, holder = new THREE.Group(), turn = new THREE.Group();
    turn.add(root); turn.rotation.set(...p.rotation.map(THREE.MathUtils.degToRad)); holder.add(turn); holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder, true), size = box.getSize(new THREE.Vector3()), s = p.width / size.x;
    turn.position.set(-(box.min.x + size.x * p.pivot[0]), -(box.min.y + size.y * p.pivot[1]), -(box.min.z + size.z * p.pivot[2])).multiplyScalar(s); turn.scale.setScalar(s);
    holder.position.set(...p.position); this.loaded.set(id, holder); return holder;
  }
}
