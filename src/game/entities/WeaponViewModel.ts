import * as THREE from 'three';
import { WeaponModelConfig } from '../config/weaponAssets';
import { Team, WeaponId } from '../types';
import { FirstPersonArms } from './FirstPersonArms';
import { loadGlbFromFile, loadGlbFromUrl } from './GltfLoaderFactory';
import { optimizeObject3DAsync } from './MeshOptimizer';
import { buildProceduralWeapon } from './ProceduralWeapons';

const _box = new THREE.Box3();
const _center = new THREE.Vector3();
const _size = new THREE.Vector3();

export class WeaponViewModel {
  public readonly root = new THREE.Group();
  private readonly swayGroup = new THREE.Group();
  private readonly weaponMount = new THREE.Group();
  private readonly modelHolder = new THREE.Group();
  private readonly muzzleFlash: THREE.Mesh;
  private readonly muzzleMarker: THREE.Mesh;

  private arms: FirstPersonArms;
  private configs: Record<WeaponId, WeaponModelConfig>;
  private activeWeapon: WeaponId = 'm4';

  private loadedScenes = new Map<WeaponId, THREE.Group>();
  private attemptedUrls = new Set<string>();
  private pendingUrls = new Set<string>();
  private currentWeaponMesh: THREE.Object3D | null = null;

  // Animation states
  private bobTimer = 0;
  private swayX = 0;
  private swayY = 0;
  private recoilZ = 0;
  private recoilRotX = 0;
  private equipTimer = 0;
  private equipDuration = 0.4;
  private reloadTimer = 0;
  private reloadDuration = 2.2;
  private boltTimer = 0;
  private boltDuration = 0.85;
  private flashTimer = 0;
  private showMuzzleMarker = false;
  private scopedHidden = false;

  constructor(team: Team, configs: Record<WeaponId, WeaponModelConfig>) {
    this.configs = configs;
    this.root.name = 'WeaponViewModelRoot';

    this.arms = new FirstPersonArms(team);
    this.arms.attachHandGroupsToRoot(this.swayGroup);
    this.swayGroup.add(this.arms.group);
    this.swayGroup.add(this.weaponMount);
    this.weaponMount.add(this.modelHolder);
    this.root.add(this.swayGroup);

    // Muzzle flash star
    const flashGeo = new THREE.SphereGeometry(0.055, 6, 6);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffd275,
      transparent: true,
      opacity: 0.92,
    });
    this.muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
    this.muzzleFlash.visible = false;
    this.muzzleFlash.frustumCulled = false;
    this.weaponMount.add(this.muzzleFlash);

    // Calibration red-dot marker for F8 alignment
    const markerGeo = new THREE.SphereGeometry(0.016, 10, 10);
    const markerMat = new THREE.MeshBasicMaterial({
      color: 0xff2233,
      depthTest: false,
    });
    this.muzzleMarker = new THREE.Mesh(markerGeo, markerMat);
    this.muzzleMarker.visible = false;
    this.muzzleMarker.renderOrder = 999;
    this.muzzleMarker.frustumCulled = false;
    this.weaponMount.add(this.muzzleMarker);

    this.setWeapon(team === 'CT' ? 'm4' : 'ak');
  }

  public setTeam(team: Team): void {
    this.arms.setTeam(team);
  }

  public setWeapon(weaponId: WeaponId): void {
    this.activeWeapon = weaponId;
    this.reloadTimer = 0;
    this.boltTimer = 0;
    this.mountActiveModel();
    this.applyActiveConfig();
    this.triggerEquip();
  }

  public updateConfigs(configs: Record<WeaponId, WeaponModelConfig>): void {
    this.configs = configs;
    this.applyActiveConfig();
  }

  public setMuzzleMarkerVisible(visible: boolean): void {
    this.showMuzzleMarker = visible;
    this.muzzleMarker.visible = visible && !this.scopedHidden;
  }

  public setScopedHidden(hidden: boolean): void {
    this.scopedHidden = hidden;
    this.root.visible = !hidden;
  }

  private mountActiveModel(): void {
    if (this.currentWeaponMesh) {
      this.modelHolder.remove(this.currentWeaponMesh);
      this.currentWeaponMesh = null;
    }

    const cfg = this.configs[this.activeWeapon];
    const cached = this.loadedScenes.get(this.activeWeapon);
    if (cached) {
      this.currentWeaponMesh = cached;
      this.modelHolder.add(cached);
      return;
    }

    // Immediate procedural fallback so weapon is always visible with zero delay
    const fallback = buildProceduralWeapon(this.activeWeapon);
    this.currentWeaponMesh = fallback;
    this.modelHolder.add(fallback);

    // Attempt background GLTF load once per URL (with graceful fallback if missing)
    if (
      cfg.modelUrl &&
      !this.attemptedUrls.has(cfg.modelUrl) &&
      !this.pendingUrls.has(cfg.modelUrl)
    ) {
      this.pendingUrls.add(cfg.modelUrl);
      void this.tryLoadUrlModel(this.activeWeapon, cfg.modelUrl, cfg.autoNormalizeSize);
    }
  }

  private async tryLoadUrlModel(weaponId: WeaponId, url: string, targetSize: number): Promise<void> {
    try {
      const res = await loadGlbFromUrl(url);
      if (res.status === 'missing') {
        this.attemptedUrls.add(url);
        return;
      }
      if (res.status === 'error') {
        console.warn(`[WeaponViewModel] 武器 ${weaponId} (${url}) 加载失败: ${res.message}`);
        return;
      }

      this.attemptedUrls.add(url);
      const normalized = await this.normalizeLoadedModel(res.gltf.scene, targetSize);
      this.loadedScenes.set(weaponId, normalized);
      if (this.activeWeapon === weaponId) {
        this.mountActiveModel();
        this.applyActiveConfig();
      }
    } catch (err) {
      console.warn(`[WeaponViewModel] 武器 ${weaponId} (${url}) 处理异常:`, err);
    } finally {
      this.pendingUrls.delete(url);
    }
  }

  public async loadCustomGlbFile(weaponId: WeaponId, file: File): Promise<{ ok: boolean; message: string }> {
    try {
      const gltf = await loadGlbFromFile(file);
      const targetSize = this.configs[weaponId].autoNormalizeSize;
      const normalized = await this.normalizeLoadedModel(gltf.scene, targetSize);
      this.loadedScenes.set(weaponId, normalized);
      if (this.activeWeapon === weaponId) {
        this.mountActiveModel();
        this.applyActiveConfig();
      }
      return { ok: true, message: `已成功加载并轻量化 ${file.name}` };
    } catch (err) {
      console.warn(`[WeaponViewModel] 自定义武器模型 ${file.name} 加载失败:`, err);
      return {
        ok: false,
        message: `模型加载失败：${err instanceof Error ? err.message : '格式无效'}`,
      };
    }
  }

  private async normalizeLoadedModel(scene: THREE.Group, targetSize: number): Promise<THREE.Group> {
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

    const maxDim = Math.max(_size.x, _size.y, _size.z, 0.0001);
    const normScale = targetSize / maxDim;

    scene.position.sub(_center);
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.frustumCulled = false;
      }
    });

    wrapper.add(scene);
    wrapper.scale.setScalar(normScale);
    return wrapper;
  }

  public resetToProcedural(weaponId: WeaponId): void {
    this.loadedScenes.delete(weaponId);
    if (this.activeWeapon === weaponId) {
      this.mountActiveModel();
      this.applyActiveConfig();
    }
  }

  public applyActiveConfig(): void {
    const cfg = this.configs[this.activeWeapon];
    this.weaponMount.position.set(cfg.position[0], cfg.position[1], cfg.position[2]);
    this.modelHolder.rotation.set(
      THREE.MathUtils.degToRad(cfg.rotation[0]),
      THREE.MathUtils.degToRad(cfg.rotation[1]),
      THREE.MathUtils.degToRad(cfg.rotation[2])
    );
    this.modelHolder.scale.setScalar(cfg.scale);

    this.muzzleFlash.position.set(cfg.muzzleOffset[0], cfg.muzzleOffset[1], cfg.muzzleOffset[2]);
    this.muzzleMarker.position.set(cfg.muzzleOffset[0], cfg.muzzleOffset[1], cfg.muzzleOffset[2]);
    this.muzzleMarker.visible = this.showMuzzleMarker && !this.scopedHidden;

    this.arms.setVisible(!cfg.hideProceduralArms);
  }

  public triggerEquip(): void {
    this.equipDuration = 0.34;
    this.equipTimer = this.equipDuration;
  }

  public triggerFire(isSniper: boolean): void {
    this.recoilZ = isSniper ? 0.095 : 0.042;
    this.recoilRotX = isSniper ? 0.14 : 0.045;
    this.flashTimer = 0.045;
    this.muzzleFlash.visible = !this.scopedHidden;
    this.muzzleFlash.scale.setScalar(0.85 + Math.random() * 0.55);
  }

  public triggerReload(durationSec: number): void {
    this.reloadDuration = Math.max(0.5, durationSec);
    this.reloadTimer = this.reloadDuration;
  }

  public cancelReload(): void {
    this.reloadTimer = 0;
  }

  public triggerBoltCycle(): void {
    this.boltDuration = 0.72;
    this.boltTimer = this.boltDuration;
  }

  public getMuzzleWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    this.muzzleFlash.getWorldPosition(target);
    return target;
  }

  public update(
    dt: number,
    horizSpeed: number,
    grounded: boolean,
    lookDeltaX: number,
    lookDeltaY: number
  ): void {
    const cfg = this.configs[this.activeWeapon];

    // 1. Movement bobbing
    if (grounded && horizSpeed > 0.35) {
      this.bobTimer += dt * (4.5 + horizSpeed * 1.15);
    } else {
      this.bobTimer += dt * 1.4;
    }
    const moveFactor = grounded ? Math.min(1, horizSpeed / 6.0) : 0.12;
    const bobX = Math.cos(this.bobTimer) * 0.0085 * moveFactor;
    const bobY = Math.abs(Math.sin(this.bobTimer)) * -0.011 * moveFactor + Math.sin(this.bobTimer * 0.5) * 0.002;

    // 2. Mouse sway inertia
    const targetSwayX = THREE.MathUtils.clamp(-lookDeltaX * 0.0014, -0.032, 0.032);
    const targetSwayY = THREE.MathUtils.clamp(lookDeltaY * 0.0014, -0.032, 0.032);
    const swayAlpha = 1 - Math.exp(-14 * dt);
    this.swayX += (targetSwayX - this.swayX) * swayAlpha;
    this.swayY += (targetSwayY - this.swayY) * swayAlpha;

    // 3. Recoil kick recovery
    const recAlpha = 1 - Math.exp(-18 * dt);
    this.recoilZ += (0 - this.recoilZ) * recAlpha;
    this.recoilRotX += (0 - this.recoilRotX) * recAlpha;

    // 4. Muzzle flash decay
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        this.muzzleFlash.visible = false;
      }
    }

    // 5. Equip / Reload / Bolt animation phases
    let equipDrop = 0;
    if (this.equipTimer > 0) {
      this.equipTimer = Math.max(0, this.equipTimer - dt);
      const t = this.equipTimer / this.equipDuration;
      equipDrop = t * t * 0.24;
    }

    let reloadPhase = 0;
    if (this.reloadTimer > 0) {
      this.reloadTimer = Math.max(0, this.reloadTimer - dt);
      reloadPhase = 1 - this.reloadTimer / this.reloadDuration;
    }

    let boltPhase = 0;
    if (this.boltTimer > 0) {
      this.boltTimer = Math.max(0, this.boltTimer - dt);
      boltPhase = 1 - this.boltTimer / this.boltDuration;
    }

    // Apply transforms to swayGroup & weaponMount
    this.swayGroup.position.set(this.swayX + bobX, this.swayY + bobY - equipDrop, this.recoilZ);
    this.swayGroup.rotation.set(this.recoilRotX, -this.swayX * 0.9, this.swayX * 0.65);

    const reloadTilt = reloadPhase > 0 ? Math.sin(reloadPhase * Math.PI) : 0;
    this.weaponMount.position.set(
      cfg.position[0],
      cfg.position[1] - reloadTilt * 0.045,
      cfg.position[2]
    );
    this.weaponMount.rotation.set(
      reloadTilt * 0.22 + (boltPhase > 0 ? Math.sin(boltPhase * Math.PI) * 0.08 : 0),
      reloadTilt * 0.16,
      reloadTilt * 0.34
    );
    this.weaponMount.updateMatrix();

    // Update FirstPersonArms grip & forearm aim
    if (!cfg.hideProceduralArms && !this.scopedHidden) {
      this.arms.setVisible(true);
      this.arms.updateAlignment(
        this.weaponMount,
        cfg.leftHandOffset,
        cfg.rightHandOffset,
        reloadPhase,
        boltPhase
      );
    } else {
      this.arms.setVisible(false);
    }
  }

  public dispose(): void {
    this.arms.dispose();
    this.muzzleFlash.geometry.dispose();
    (this.muzzleFlash.material as THREE.Material).dispose();
    this.muzzleMarker.geometry.dispose();
    (this.muzzleMarker.material as THREE.Material).dispose();
  }
}
