import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DECORATIONS, GARDEN_SLOTS, type GardenLayout, type DecorationId } from './garden';
import { publicAssetUrl, decorationAsset, type ArtProfile } from './art-assets';
import { finishAssetMaterials } from './art-materials';

export class GardenView {
  readonly group = new THREE.Group();
  private templates = new Map<string, THREE.Group>();
  private objects = new THREE.Group();
  private rings: THREE.Mesh[] = [];
  private editing=false;
  private highlighted:number|null=null;
  constructor(parent: THREE.Group, private profile: ArtProfile = 'sample',private bay=false) {
    parent.add(this.group); this.group.add(this.objects); this.group.visible = false;
    for (const slot of GARDEN_SLOTS) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.10, 0.115, 32), new THREE.MeshBasicMaterial({ color: '#8dded4', side: THREE.DoubleSide,transparent:bay,opacity:bay?.23:1,depthWrite:!bay }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(slot.x, 0.125, slot.z); this.group.add(ring); this.rings.push(ring);
    }
  }
  async load(onError: (id: string, error: unknown) => void, onLoaded: (id:string)=>void = ()=>{}) {
    const loader = new GLTFLoader();
    await Promise.all(DECORATIONS.map(async item => {
      try {
        const asset=decorationAsset(item.id,this.profile);
        const gltf = await loader.loadAsync(publicAssetUrl(asset.url));
        if(this.profile==='candidate')finishAssetMaterials(gltf.scene,'decoration',item.id,this.bay);
        gltf.scene.updateMatrixWorld(true);
        const model = new THREE.Group();
        // These packs are palette catalogues laid out in a row. Use one audited variant per prop.
        const sourceNode = asset.sourceNode;
        if (sourceNode) {
          const source = gltf.scene.getObjectByName(sourceNode);
          if (!source) throw new Error(`expected source node ${sourceNode}, actual ${gltf.scene.children.map(n => n.name)}`);
          const instance = source.clone(true); source.matrixWorld.decompose(instance.position, instance.quaternion, instance.scale); model.add(instance);
        } else model.add(gltf.scene);
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model); const size = box.getSize(new THREE.Vector3());
        const scale = item.size / Math.max(size.x, size.y, size.z);
        if (!Number.isFinite(scale) || scale <= 0) throw new Error(`expected nonempty bounds, actual ${size.toArray()}`);
        model.scale.multiplyScalar(scale);
        model.position.sub(new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2).multiplyScalar(scale));
        if(this.profile==='candidate')model.traverse(object=>{if(object instanceof THREE.Mesh){object.castShadow=true;object.receiveShadow=true;}});
        this.templates.set(item.id, model);
        onLoaded(item.id);
      } catch (e) { onError(item.id, e); }
    }));
    return this.templates.size;
  }
  available(id: string) { return this.templates.has(id); }
  /** The cache owns geometry/materials; scenery clones follow the same ownership as layout clones. */
  cloneDecoration(id: DecorationId) { return this.templates.get(id)?.clone(true); }
  sync(layout: GardenLayout) {
    // Instances share immutable source geometry/materials. Removing them does not dispose the cache.
    this.objects.clear();
    this.rings.forEach((ring,i)=>{ring.userData.occupied=!!layout[i];});
    layout.forEach((item, index) => {
      if (!item) return;
      const template = this.templates.get(item.decoration); if (!template) return;
      const anchor = new THREE.Group(); anchor.add(template.clone(true));
      anchor.userData.slot=index;
      const slot = GARDEN_SLOTS[index]; anchor.position.set(slot.x, -0.08, slot.z);
      anchor.traverse(n=>{if(n instanceof THREE.Mesh)n.userData.propSlot=index;});
      anchor.rotation.y = item.rotation * Math.PI / 2; this.objects.add(anchor);
    });
    if(this.bay)this.highlight(this.highlighted);
  }
  presentDecoration(index:number,visible:boolean,lift=0){
    const anchor=this.objects.children.find(n=>n.userData.slot===index);
    if(anchor){anchor.visible=visible;anchor.position.y=-.08+lift;}
  }
  highlight(index: number | null) {
    this.highlighted=index;
    this.rings.forEach((ring,i)=>{
      const material=ring.material as THREE.MeshBasicMaterial;
      material.color.set(i===index?'#abfff2':'#8dded4');
      if(this.bay){
        ring.visible=i===index||!ring.userData.occupied;
        material.opacity=i===index?.85:this.editing?.55:.13;
      }
    });
  }
  setEditing(editing:boolean){if(!this.bay||this.editing===editing)return;this.editing=editing;this.highlight(this.highlighted);}
  hitSlot(ray: THREE.Ray) {
    this.group.updateWorldMatrix(true, true);
    const local = ray.clone().applyMatrix4(this.group.matrixWorld.clone().invert());
    const point = local.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.125), new THREE.Vector3());
    // The whole circular target is clickable, including the ring's empty center.
    return point ? this.slotAt(point) : null;
  }
  slotDistance(ray: THREE.Ray) {
    this.group.updateWorldMatrix(true, true);
    const local = ray.clone().applyMatrix4(this.group.matrixWorld.clone().invert());
    const point = local.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.125), new THREE.Vector3());
    return point && this.slotAt(point) !== null ? point.applyMatrix4(this.group.matrixWorld).distanceTo(ray.origin) : Infinity;
  }
  slotAt(point: { x: number; z: number }) {
    let result: number | null = null; let distance = 0.15;
    GARDEN_SLOTS.forEach((slot, i) => { const d = Math.hypot(slot.x - point.x, slot.z - point.z); if (d < distance) { result = i; distance = d; } });
    return result;
  }
}
