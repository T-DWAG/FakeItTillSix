import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ItemDefinition } from '../core/types.ts';

function buildShapeGeometry(item: ItemDefinition): THREE.BufferGeometry {
  switch (item.fallbackShape) {
    case 'cylinder':
      return new THREE.CylinderGeometry(0.18, 0.18, 0.42, 12);
    case 'sphere':
      return new THREE.SphereGeometry(0.22, 12, 10);
    case 'cone':
      return new THREE.ConeGeometry(0.22, 0.42, 10);
    case 'torus':
      return new THREE.TorusGeometry(0.2, 0.06, 8, 16);
    case 'plane':
      return new THREE.BoxGeometry(0.36, 0.28, 0.05);
    case 'box':
    default:
      return new THREE.BoxGeometry(0.32, 0.32, 0.32);
  }
}

export function createItemFallbackMesh(item: ItemDefinition): THREE.Object3D {
  const geom = buildShapeGeometry(item);
  const mat = new THREE.MeshStandardMaterial({
    color: item.fallbackColor,
    roughness: 0.45,
    metalness: item.rarity === 'epic' ? 0.35 : 0.08,
    emissive: item.category === 'heal' ? item.fallbackColor : '#000000',
    emissiveIntensity: item.category === 'heal' ? 0.25 : 0
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.name = `fallback_${item.id}`;
  return mesh;
}

export class AssetLoader {
  private readonly gltfLoader = new GLTFLoader();
  private readonly cache = new Map<string, THREE.Group | 'missing'>();
  private readonly inflight = new Map<string, Promise<THREE.Group | null>>();

  getOrCreateModel(id: string, fallbackFactory: () => THREE.Object3D): THREE.Group {
    const wrapper = new THREE.Group();
    wrapper.name = `asset_${id}`;

    const cached = this.cache.get(id);
    if (cached && cached !== 'missing') {
      wrapper.add(cached.clone(true));
      return wrapper;
    }

    wrapper.add(fallbackFactory());
    if (cached === 'missing' || typeof window === 'undefined') {
      return wrapper;
    }

    void this.loadGlbOnce(id).then((loaded) => {
      if (!loaded) return;
      wrapper.clear();
      wrapper.add(loaded.clone(true));
    });

    return wrapper;
  }

  private loadGlbOnce(id: string): Promise<THREE.Group | null> {
    const existing = this.inflight.get(id);
    if (existing) return existing;

    const url = `/assets/models/${id}.glb`;
    const task = fetch(url, { method: 'HEAD' })
      .then((res) => {
        if (!res.ok) {
          this.cache.set(id, 'missing');
          return null;
        }
        return this.gltfLoader.loadAsync(url).then((gltf) => {
          gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          this.cache.set(id, gltf.scene);
          return gltf.scene;
        });
      })
      .catch(() => {
        this.cache.set(id, 'missing');
        return null;
      })
      .finally(() => {
        this.inflight.delete(id);
      });

    this.inflight.set(id, task);
    return task;
  }
}
