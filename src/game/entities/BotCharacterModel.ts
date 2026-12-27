import * as THREE from 'three';
import { CharacterModelConfig, DEFAULT_CHARACTER_ASSET_CONFIGS } from '../config/characterAssets';
import { HitboxZone, Team, WeaponId } from '../types';
import { CharacterAssetCache, CharacterTintableMaterial } from './CharacterAssetCache';
import { buildProceduralWeapon } from './ProceduralWeapons';

export interface HitboxTag {
  actorId: string;
  zone: HitboxZone;
}

let _sharedContactGeo: THREE.BufferGeometry | null = null;
let _sharedContactMat: THREE.MeshBasicMaterial | null = null;

function getContactShadowAssets(): {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshBasicMaterial;
} {
  if (!_sharedContactGeo || !_sharedContactMat) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.5,
      size * 0.06,
      size * 0.5,
      size * 0.5,
      size * 0.5
    );
    grad.addColorStop(0, 'rgba(10, 8, 6, 0.58)');
    grad.addColorStop(0.5, 'rgba(10, 8, 6, 0.28)');
    grad.addColorStop(1, 'rgba(10, 8, 6, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    _sharedContactGeo = new THREE.CircleGeometry(0.48, 20);
    _sharedContactGeo.rotateX(-Math.PI / 2);

    _sharedContactMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
  }
  return { geometry: _sharedContactGeo, material: _sharedContactMat };
}

export class BotCharacterModel {
  public readonly group = new THREE.Group();
  public readonly hitboxes: THREE.Mesh[] = [];

  private actorId: string;
  private team: Team;
  private config: CharacterModelConfig;
  private bodyGroup = new THREE.Group();
  private proceduralGroup = new THREE.Group();
  private customModelHolder = new THREE.Group();
  private leftLegPivot = new THREE.Group();
  private rightLegPivot = new THREE.Group();
  private weaponPivot = new THREE.Group();
  private headMesh: THREE.Mesh;
  private contactShadow: THREE.Mesh;

  private armorMat: THREE.MeshLambertMaterial;
  private clothMat: THREE.MeshLambertMaterial;
  private accentMat: THREE.MeshLambertMaterial;
  private headGearMat: THREE.MeshLambertMaterial;
  private customMaterials: CharacterTintableMaterial[] = [];

  private heldWeaponMesh: THREE.Object3D | null = null;
  private customModelActive = false;
  private walkCycle = 0;
  private spawnGlowActive = false;
  private disposed = false;

  constructor(
    actorId: string,
    team: Team,
    weapon: WeaponId,
    config?: CharacterModelConfig
  ) {
    this.actorId = actorId;
    this.team = team;
    this.config = config ?? DEFAULT_CHARACTER_ASSET_CONFIGS[team];

    const shadowAssets = getContactShadowAssets();
    this.contactShadow = new THREE.Mesh(shadowAssets.geometry, shadowAssets.material);
    this.contactShadow.position.y = 0.02;
    this.contactShadow.userData.isSharedGeometry = true;
    this.contactShadow.userData.isSharedMaterial = true;
    this.group.add(this.contactShadow);

    this.group.add(this.bodyGroup);
    this.bodyGroup.add(this.proceduralGroup);
    this.bodyGroup.add(this.customModelHolder);

    const isCT = team === 'CT';
    this.armorMat = new THREE.MeshLambertMaterial({
      color: isCT ? 0x263952 : 0x6f4e37,
    });
    this.clothMat = new THREE.MeshLambertMaterial({
      color: isCT ? 0x3b5372 : 0xa88d67,
    });
    this.accentMat = new THREE.MeshLambertMaterial({
      color: isCT ? 0x1a2433 : 0x993529,
    });
    this.headGearMat = new THREE.MeshLambertMaterial({
      color: isCT ? 0x1e293b : 0x2b2623,
    });
    const skinMat = new THREE.MeshLambertMaterial({
      color: 0xc99674,
    });

    // Procedural fallback legs
    const legGeo = new THREE.BoxGeometry(0.18, 0.76, 0.2);
    const bootGeo = new THREE.BoxGeometry(0.19, 0.16, 0.26);

    this.leftLegPivot.position.set(-0.13, 0.76, 0);
    const lLeg = new THREE.Mesh(legGeo, this.clothMat);
    lLeg.position.y = -0.38;
    const lBoot = new THREE.Mesh(bootGeo, this.headGearMat);
    lBoot.position.set(0, -0.68, -0.02);
    this.leftLegPivot.add(lLeg, lBoot);

    this.rightLegPivot.position.set(0.13, 0.76, 0);
    const rLeg = new THREE.Mesh(legGeo, this.clothMat);
    rLeg.position.y = -0.38;
    const rBoot = new THREE.Mesh(bootGeo, this.headGearMat);
    rBoot.position.set(0, -0.68, -0.02);
    this.rightLegPivot.add(rLeg, rBoot);

    this.proceduralGroup.add(this.leftLegPivot, this.rightLegPivot);

    // Procedural fallback torso
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.26), this.clothMat);
    pelvis.position.set(0, 0.88, 0);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.29), this.armorMat);
    chest.position.set(0, 1.22, 0);

    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.33), this.accentMat);
    pouch.position.set(0, 1.13, -0.02);
    this.proceduralGroup.add(pelvis, chest, pouch);

    // Procedural fallback arms
    const armGeo = new THREE.BoxGeometry(0.13, 0.42, 0.14);
    const leftArm = new THREE.Mesh(armGeo, this.clothMat);
    leftArm.position.set(-0.29, 1.24, -0.14);
    leftArm.rotation.set(1.15, 0, -0.25);

    const rightArm = new THREE.Mesh(armGeo, this.clothMat);
    rightArm.position.set(0.28, 1.22, -0.12);
    rightArm.rotation.set(1.22, 0, 0.18);
    this.proceduralGroup.add(leftArm, rightArm);

    // Procedural fallback head
    this.headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), skinMat);
    this.headMesh.position.set(0, 1.59, 0);

    if (isCT) {
      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(0.165, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
        this.headGearMat
      );
      helmet.position.set(0, 1.61, 0);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.08), this.accentMat);
      visor.position.set(0, 1.61, -0.13);
      this.proceduralGroup.add(helmet, visor);
    } else {
      const balaclava = new THREE.Mesh(new THREE.SphereGeometry(0.152, 12, 10), this.headGearMat);
      balaclava.position.set(0, 1.59, 0);
      const bandana = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.055, 12), this.accentMat);
      bandana.position.set(0, 1.65, 0);
      this.proceduralGroup.add(balaclava, bandana);
    }
    this.proceduralGroup.add(this.headMesh);

    // Third-person weapon mount
    this.bodyGroup.add(this.weaponPivot);
    this.setWeapon(weapon);
    this.applyConfig(this.config);

    // Invisible segmented Hitbox colliders (head / chest / stomach / limbs)
    const invisibleHitMat = new THREE.MeshBasicMaterial({ visible: false });
    const addHitbox = (geo: THREE.BufferGeometry, x: number, y: number, z: number, zone: HitboxZone) => {
      const hb = new THREE.Mesh(geo, invisibleHitMat);
      hb.position.set(x, y, z);
      hb.userData = { actorId: this.actorId, zone } satisfies HitboxTag;
      this.bodyGroup.add(hb);
      this.hitboxes.push(hb);
    };

    addHitbox(new THREE.SphereGeometry(0.19, 8, 8), 0, 1.59, 0, 'head');
    addHitbox(new THREE.BoxGeometry(0.50, 0.42, 0.34), 0, 1.24, 0, 'chest');
    addHitbox(new THREE.BoxGeometry(0.46, 0.28, 0.32), 0, 0.89, 0, 'stomach');
    addHitbox(new THREE.BoxGeometry(0.48, 0.76, 0.32), 0, 0.38, 0, 'limbs');
    addHitbox(new THREE.BoxGeometry(0.18, 0.44, 0.36), -0.30, 1.22, -0.14, 'limbs');
    addHitbox(new THREE.BoxGeometry(0.18, 0.44, 0.36), 0.30, 1.22, -0.14, 'limbs');

    // Async load shared GLB character model (keeps procedural fallback visible until ready)
    void this.loadSharedGlbModel();
  }

  public async loadSharedGlbModel(): Promise<void> {
    const inst = await CharacterAssetCache.getClone(
      this.team,
      this.config.modelUrl,
      this.config.targetHeight
    );
    if (this.disposed || !inst) return;

    this.clearCustomHolder();
    this.customMaterials = inst.materials;
    this.customModelHolder.add(inst.scene);
    this.customModelActive = true;
    this.proceduralGroup.visible = false;
    this.applyConfig(this.config);

    // Re-apply spawn glow if active when async load finishes
    if (this.spawnGlowActive) {
      this.applySpawnGlowMaterials(true);
    }
  }

  public revertToProcedural(): void {
    this.clearCustomHolder();
    this.customModelActive = false;
    this.proceduralGroup.visible = true;
    this.applyConfig(this.config);
  }

  private clearCustomHolder(): void {
    while (this.customModelHolder.children.length > 0) {
      this.customModelHolder.remove(this.customModelHolder.children[0]);
    }
    for (const mat of this.customMaterials) {
      mat.dispose();
    }
    this.customMaterials = [];
  }

  public applyConfig(cfg: CharacterModelConfig): void {
    this.config = cfg;

    this.customModelHolder.position.set(cfg.position[0], cfg.position[1], cfg.position[2]);
    this.customModelHolder.rotation.set(
      THREE.MathUtils.degToRad(cfg.rotation[0]),
      THREE.MathUtils.degToRad(cfg.rotation[1]),
      THREE.MathUtils.degToRad(cfg.rotation[2])
    );
    this.customModelHolder.scale.setScalar(cfg.scale);

    if (this.customModelActive) {
      this.weaponPivot.position.set(cfg.weaponOffset[0], cfg.weaponOffset[1], cfg.weaponOffset[2]);
      this.weaponPivot.rotation.set(
        THREE.MathUtils.degToRad(cfg.weaponRotation[0]),
        THREE.MathUtils.degToRad(cfg.weaponRotation[1]),
        THREE.MathUtils.degToRad(cfg.weaponRotation[2])
      );
      this.weaponPivot.visible = !cfg.hideHeldWeapon;
    } else {
      this.weaponPivot.position.set(0.14, 1.26, -0.32);
      this.weaponPivot.rotation.set(0, 0, 0);
      this.weaponPivot.visible = true;
    }
  }

  public setWeapon(weapon: WeaponId): void {
    if (this.heldWeaponMesh) {
      this.weaponPivot.remove(this.heldWeaponMesh);
    }
    const w = buildProceduralWeapon(weapon);
    w.scale.setScalar(0.88);
    w.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        (child as THREE.Mesh).castShadow = false;
      }
    });
    this.heldWeaponMesh = w;
    this.weaponPivot.add(w);
  }

  public setSpawnProtected(protectedNow: boolean): void {
    if (this.spawnGlowActive === protectedNow) return;
    this.spawnGlowActive = protectedNow;
    this.applySpawnGlowMaterials(protectedNow);
  }

  private applySpawnGlowMaterials(protectedNow: boolean): void {
    const emissiveHex = protectedNow ? (this.team === 'CT' ? 0x38bdf8 : 0xf59e0b) : 0x000000;
    const intensity = protectedNow ? 0.45 : 0;

    for (const mat of [this.armorMat, this.clothMat, this.accentMat]) {
      mat.emissive.setHex(emissiveHex);
      mat.emissiveIntensity = intensity;
    }
    for (const mat of this.customMaterials) {
      mat.emissive.setHex(emissiveHex);
      mat.emissiveIntensity = intensity;
    }
  }

  public updateVisual(
    x: number,
    y: number,
    z: number,
    yaw: number,
    speed: number,
    crouching: boolean,
    alive: boolean,
    dt: number
  ): void {
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
    this.contactShadow.visible = alive;

    if (!alive) {
      // Collapse onto ground during 2s respawn window
      this.bodyGroup.rotation.x += (-Math.PI / 2 - this.bodyGroup.rotation.x) * Math.min(1, dt * 12);
      this.bodyGroup.position.y += (0.2 - this.bodyGroup.position.y) * Math.min(1, dt * 12);
      return;
    }

    this.contactShadow.scale.setScalar(crouching ? 1.08 : 1.0);
    this.bodyGroup.rotation.x = 0;
    this.bodyGroup.position.y = crouching ? -0.34 : 0;
    this.bodyGroup.scale.y = crouching ? 0.78 : 1;

    if (speed > 0.35) {
      this.walkCycle += dt * speed * 1.9;
      const swing = Math.sin(this.walkCycle) * 0.55;
      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;

      if (this.customModelActive) {
        // Subtle locomotion stride bounce, sway, and forward lean for static GLB characters
        const strideBob = Math.abs(Math.sin(this.walkCycle)) * 0.045;
        const swayRoll = Math.sin(this.walkCycle) * 0.035;
        this.customModelHolder.position.y = this.config.position[1] + strideBob;
        this.customModelHolder.rotation.z =
          THREE.MathUtils.degToRad(this.config.rotation[2]) + swayRoll;
        this.customModelHolder.rotation.x =
          THREE.MathUtils.degToRad(this.config.rotation[0]) - 0.045;
      }
    } else {
      this.leftLegPivot.rotation.x *= 0.82;
      this.rightLegPivot.rotation.x *= 0.82;

      if (this.customModelActive) {
        this.customModelHolder.position.y = this.config.position[1];
        this.customModelHolder.rotation.z = THREE.MathUtils.degToRad(this.config.rotation[2]);
        this.customModelHolder.rotation.x = THREE.MathUtils.degToRad(this.config.rotation[0]);
      }
    }
  }

  public getEyePosition(target: THREE.Vector3): THREE.Vector3 {
    return target.set(this.group.position.x, this.group.position.y + 1.56, this.group.position.z);
  }

  public getMuzzleWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    this.weaponPivot.getWorldPosition(target);
    return target;
  }

  public dispose(): void {
    this.disposed = true;
    this.clearCustomHolder();
    this.group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        if (!m.userData?.isSharedGeometry) {
          m.geometry.dispose();
        }
        if (!m.userData?.isSharedMaterial) {
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      }
    });
  }
}
