import * as THREE from 'three';
import { HitboxZone, Team, WeaponId } from '../types';
import { buildProceduralWeapon } from './ProceduralWeapons';

export interface HitboxTag {
  actorId: string;
  zone: HitboxZone;
}

export class BotCharacterModel {
  public readonly group = new THREE.Group();
  public readonly hitboxes: THREE.Mesh[] = [];

  private actorId: string;
  private team: Team;
  private bodyGroup = new THREE.Group();
  private leftLegPivot = new THREE.Group();
  private rightLegPivot = new THREE.Group();
  private weaponPivot = new THREE.Group();
  private headMesh: THREE.Mesh;
  private armorMat: THREE.MeshStandardMaterial;
  private clothMat: THREE.MeshStandardMaterial;
  private accentMat: THREE.MeshStandardMaterial;
  private headGearMat: THREE.MeshStandardMaterial;

  private heldWeaponMesh: THREE.Object3D | null = null;
  private walkCycle = 0;
  private spawnGlowActive = false;

  constructor(actorId: string, team: Team, weapon: WeaponId) {
    this.actorId = actorId;
    this.team = team;
    this.group.add(this.bodyGroup);

    const isCT = team === 'CT';
    this.armorMat = new THREE.MeshStandardMaterial({
      color: isCT ? 0x263952 : 0x6f4e37,
      roughness: 0.72,
      metalness: 0.14,
    });
    this.clothMat = new THREE.MeshStandardMaterial({
      color: isCT ? 0x3b5372 : 0xa88d67,
      roughness: 0.86,
      metalness: 0.04,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: isCT ? 0x1a2433 : 0x993529,
      roughness: 0.68,
      metalness: 0.12,
    });
    this.headGearMat = new THREE.MeshStandardMaterial({
      color: isCT ? 0x1e293b : 0x2b2623,
      roughness: 0.56,
      metalness: 0.25,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xc99674,
      roughness: 0.75,
      metalness: 0.02,
    });

    // Legs (pivoted at hip y = 0.76, feet touch y = 0)
    const legGeo = new THREE.BoxGeometry(0.18, 0.76, 0.2);
    const bootGeo = new THREE.BoxGeometry(0.19, 0.16, 0.26);

    this.leftLegPivot.position.set(-0.13, 0.76, 0);
    const lLeg = new THREE.Mesh(legGeo, this.clothMat);
    lLeg.position.y = -0.38;
    lLeg.castShadow = true;
    const lBoot = new THREE.Mesh(bootGeo, this.headGearMat);
    lBoot.position.set(0, -0.68, -0.02);
    lBoot.castShadow = true;
    this.leftLegPivot.add(lLeg, lBoot);

    this.rightLegPivot.position.set(0.13, 0.76, 0);
    const rLeg = new THREE.Mesh(legGeo, this.clothMat);
    rLeg.position.y = -0.38;
    rLeg.castShadow = true;
    const rBoot = new THREE.Mesh(bootGeo, this.headGearMat);
    rBoot.position.set(0, -0.68, -0.02);
    rBoot.castShadow = true;
    this.rightLegPivot.add(rLeg, rBoot);

    this.bodyGroup.add(this.leftLegPivot, this.rightLegPivot);

    // Torso (Stomach + Tactical Vest Chest)
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.26), this.clothMat);
    pelvis.position.set(0, 0.88, 0);
    pelvis.castShadow = true;

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.29), this.armorMat);
    chest.position.set(0, 1.22, 0);
    chest.castShadow = true;

    // Shoulder pads & chest rig pouches (accent details)
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.33), this.accentMat);
    pouch.position.set(0, 1.13, -0.02);
    this.bodyGroup.add(pelvis, chest, pouch);

    // Arms holding weapon forward (-Z)
    const armGeo = new THREE.BoxGeometry(0.13, 0.42, 0.14);
    const leftArm = new THREE.Mesh(armGeo, this.clothMat);
    leftArm.position.set(-0.29, 1.24, -0.14);
    leftArm.rotation.set(1.15, 0, -0.25);
    leftArm.castShadow = true;

    const rightArm = new THREE.Mesh(armGeo, this.clothMat);
    rightArm.position.set(0.28, 1.22, -0.12);
    rightArm.rotation.set(1.22, 0, 0.18);
    rightArm.castShadow = true;
    this.bodyGroup.add(leftArm, rightArm);

    // Head + Helmet / Bandana
    this.headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), skinMat);
    this.headMesh.position.set(0, 1.59, 0);
    this.headMesh.castShadow = true;

    if (isCT) {
      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(0.165, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
        this.headGearMat
      );
      helmet.position.set(0, 1.61, 0);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.08), this.accentMat);
      visor.position.set(0, 1.61, -0.13);
      this.bodyGroup.add(helmet, visor);
    } else {
      const balaclava = new THREE.Mesh(new THREE.SphereGeometry(0.152, 12, 10), this.headGearMat);
      balaclava.position.set(0, 1.59, 0);
      const bandana = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.055, 12), this.accentMat);
      bandana.position.set(0, 1.65, 0);
      this.bodyGroup.add(balaclava, bandana);
    }
    this.bodyGroup.add(this.headMesh);

    // Third-person weapon mount
    this.weaponPivot.position.set(0.14, 1.26, -0.32);
    this.bodyGroup.add(this.weaponPivot);
    this.setWeapon(weapon);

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
  }

  public setWeapon(weapon: WeaponId): void {
    if (this.heldWeaponMesh) {
      this.weaponPivot.remove(this.heldWeaponMesh);
    }
    const w = buildProceduralWeapon(weapon);
    w.scale.setScalar(0.88);
    this.heldWeaponMesh = w;
    this.weaponPivot.add(w);
  }

  public setSpawnProtected(protectedNow: boolean): void {
    if (this.spawnGlowActive === protectedNow) return;
    this.spawnGlowActive = protectedNow;
    const emissiveHex = protectedNow ? (this.team === 'CT' ? 0x38bdf8 : 0xf59e0b) : 0x000000;
    const intensity = protectedNow ? 0.48 : 0;
    for (const mat of [this.armorMat, this.clothMat, this.accentMat]) {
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

    if (!alive) {
      // Collapse onto ground during 2s respawn window
      this.bodyGroup.rotation.x += (-Math.PI / 2 - this.bodyGroup.rotation.x) * Math.min(1, dt * 12);
      this.bodyGroup.position.y += (0.2 - this.bodyGroup.position.y) * Math.min(1, dt * 12);
      return;
    }

    this.bodyGroup.rotation.x = 0;
    this.bodyGroup.position.y = crouching ? -0.34 : 0;
    this.bodyGroup.scale.y = crouching ? 0.78 : 1;

    if (speed > 0.35) {
      this.walkCycle += dt * speed * 1.9;
      const swing = Math.sin(this.walkCycle) * 0.55;
      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;
    } else {
      this.leftLegPivot.rotation.x *= 0.82;
      this.rightLegPivot.rotation.x *= 0.82;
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
    this.group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material.dispose();
        }
      }
    });
  }
}
