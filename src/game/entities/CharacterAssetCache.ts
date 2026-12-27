import * as THREE from 'three';
import { Team } from '../types';
import { loadGlbFromFile, loadGlbFromUrl } from './GltfLoaderFactory';
import { optimizeObject3DAsync } from './MeshOptimizer';

export type CharacterTintableMaterial =
  | THREE.MeshStandardMaterial
  | THREE.MeshLambertMaterial;

export interface CharacterModelInstance {
  scene: THREE.Group;
  materials: CharacterTintableMaterial[];
  animations: THREE.AnimationClip[];
}

interface CachedCharacterAsset {
  url: string;
  template: THREE.Group;
  animations: THREE.AnimationClip[];
}

const _box = new THREE.Box3();
const _center = new THREE.Vector3();
const _size = new THREE.Vector3();

class CharacterAssetCacheManager {
  private cache = new Map<Team, CachedCharacterAsset>();
  private pending = new Map<Team, Promise<CachedCharacterAsset | null>>();
  private missingUrls = new Set<string>();
  private disabledTeams = new Set<Team>();

  public clearMissingUrls(): void {
    this.missingUrls.clear();
  }

  public async getClone(
    team: Team,
    url: string,
    targetHeight: number
  ): Promise<CharacterModelInstance | null> {
    if (this.disabledTeams.has(team)) return null;
    if (!url || this.missingUrls.has(url)) return null;

    let asset = this.cache.get(team) ?? null;
    if (asset && asset.url !== url && asset.url !== '__custom__') {
      asset = null;
    }

    if (!asset) {
      let promise = this.pending.get(team);
      if (!promise) {
        promise = this.loadAndNormalize(team, url, targetHeight);
        this.pending.set(team, promise);
      }
      asset = await promise;
      this.pending.delete(team);
      if (!asset) return null;
      this.cache.set(team, asset);
    }

    return this.instantiateFromTemplate(asset);
  }

  public async loadCustomFile(
    team: Team,
    file: File,
    targetHeight: number
  ): Promise<{ ok: boolean; message: string }> {
    try {
      this.disabledTeams.delete(team);
      const gltf = await loadGlbFromFile(file);
      const normalized = await this.normalizeScene(gltf.scene, targetHeight);
      this.cache.set(team, {
        url: '__custom__',
        template: normalized,
        animations: gltf.animations ?? [],
      });
      return { ok: true, message: `已成功加载并轻量化 ${file.name}` };
    } catch (err) {
      console.warn(`[CharacterAssetCache] 自定义人物模型 ${file.name} 加载失败:`, err);
      return {
        ok: false,
        message: `人物模型加载失败：${err instanceof Error ? err.message : '格式无效'}`,
      };
    }
  }

  public disableCustomForTeam(team: Team): void {
    this.disabledTeams.add(team);
  }

  private async loadAndNormalize(
    team: Team,
    url: string,
    targetHeight: number
  ): Promise<CachedCharacterAsset | null> {
    const res = await loadGlbFromUrl(url);
    if (res.status === 'missing') {
      this.missingUrls.add(url);
      return null;
    }
    if (res.status === 'error') {
      console.warn(`[CharacterAssetCache] ${team} 模型 (${url}) 加载失败: ${res.message}`);
      return null;
    }

    try {
      const normalized = await this.normalizeScene(res.gltf.scene, targetHeight);
      return {
        url,
        template: normalized,
        animations: res.gltf.animations ?? [],
      };
    } catch (err) {
      console.warn(`[CharacterAssetCache] ${team} 模型 (${url}) 轻量化处理失败:`, err);
      return null;
    }
  }

  private async normalizeScene(scene: THREE.Group, targetHeight: number): Promise<THREE.Group> {
    await optimizeObject3DAsync(scene, {
      targetMaxTris: 8000,
      maxTextureSize: 512,
      useLambertMaterial: true,
    });

    const wrapper = new THREE.Group();
    scene.updateMatrixWorld(true);
    _box.setFromObject(scene);
    _box.getCenter(_center);
    _box.getSize(_size);

    const rawHeight = Math.max(_size.y, 0.0001);
    const scaleFactor = targetHeight / rawHeight;

    // Ground bottom-center at (0, 0, 0)
    scene.position.set(-_center.x, -_box.min.y, -_center.z);

    wrapper.add(scene);
    wrapper.scale.setScalar(scaleFactor);
    wrapper.userData.isSharedAsset = true;
    return wrapper;
  }

  private instantiateFromTemplate(asset: CachedCharacterAsset): CharacterModelInstance {
    const clone = asset.template.clone(true);
    const materials: CharacterTintableMaterial[] = [];

    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.userData.isSharedGeometry = true;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        // Clone material wrapper per bot (textures stay shared!) so spawn-protection emissive is per-bot
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => {
            const cm = m.clone();
            if (
              cm instanceof THREE.MeshLambertMaterial ||
              cm instanceof THREE.MeshStandardMaterial
            ) {
              materials.push(cm);
            }
            return cm;
          });
        } else if (mesh.material) {
          const cm = mesh.material.clone();
          if (
            cm instanceof THREE.MeshLambertMaterial ||
            cm instanceof THREE.MeshStandardMaterial
          ) {
            materials.push(cm);
          }
          mesh.material = cm;
        }
      }
    });

    return {
      scene: clone,
      materials,
      animations: asset.animations,
    };
  }
}

export const CharacterAssetCache = new CharacterAssetCacheManager();
