import * as THREE from 'three';
import { Team } from '../types';

interface ArmRig {
  group: THREE.Group;
  sleeve: THREE.Mesh;
  forearm: THREE.Mesh;
  cuff: THREE.Mesh;
  handGroup: THREE.Group;
  knucklePlate: THREE.Mesh;
  wristAnchor: THREE.Vector3;
  shoulderOrigin: THREE.Vector3;
}

const _tmpVec = new THREE.Vector3();
const _targetWorld = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

export class FirstPersonArms {
  public readonly group = new THREE.Group();
  private leftArm: ArmRig;
  private rightArm: ArmRig;
  private team: Team;

  private materials: THREE.Material[] = [];
  private geometries: THREE.BufferGeometry[] = [];

  // Shared materials swapped/colored by team
  private sleeveMat: THREE.MeshStandardMaterial;
  private forearmSkinMat: THREE.MeshStandardMaterial;
  private gloveMat: THREE.MeshStandardMaterial;
  private accentMat: THREE.MeshStandardMaterial;
  private strapMat: THREE.MeshStandardMaterial;

  constructor(team: Team) {
    this.team = team;
    this.group.name = 'FirstPersonArms';

    this.sleeveMat = new THREE.MeshStandardMaterial({ color: 0x2b3648, roughness: 0.85, metalness: 0.05 });
    this.forearmSkinMat = new THREE.MeshStandardMaterial({ color: 0xc99674, roughness: 0.72, metalness: 0.02 });
    this.gloveMat = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.78, metalness: 0.08 });
    this.accentMat = new THREE.MeshStandardMaterial({ color: 0x12151a, roughness: 0.35, metalness: 0.45 });
    this.strapMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.65, metalness: 0.15 });
    this.materials.push(this.sleeveMat, this.forearmSkinMat, this.gloveMat, this.accentMat, this.strapMat);

    this.leftArm = this.buildArm('left');
    this.rightArm = this.buildArm('right');
    this.group.add(this.leftArm.group, this.rightArm.group);

    this.setTeam(team);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private buildArm(side: 'left' | 'right'): ArmRig {
    const sign = side === 'left' ? -1 : 1;
    const armGroup = new THREE.Group();

    // Forearm shaft oriented along -Z in local arm space, extending from wrist back to offscreen shoulder/elbow
    const sleeveGeo = this.trackGeo(new THREE.CylinderGeometry(0.044, 0.056, 0.42, 10));
    sleeveGeo.rotateX(Math.PI / 2);
    const sleeve = new THREE.Mesh(sleeveGeo, this.sleeveMat);
    sleeve.position.set(0, 0, 0.25);
    sleeve.frustumCulled = false;

    const forearmGeo = this.trackGeo(new THREE.CylinderGeometry(0.036, 0.043, 0.28, 10));
    forearmGeo.rotateX(Math.PI / 2);
    const forearm = new THREE.Mesh(forearmGeo, this.forearmSkinMat);
    forearm.position.set(0, 0, 0.14);
    forearm.frustumCulled = false;

    // Rolled sleeve cuff or tactical wrist strap
    const cuffGeo = this.trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.045, 10));
    cuffGeo.rotateX(Math.PI / 2);
    const cuff = new THREE.Mesh(cuffGeo, this.strapMat);
    cuff.position.set(0, 0, 0.19);
    cuff.frustumCulled = false;

    armGroup.add(sleeve, forearm, cuff);

    // Hand + Tactical Glove Assembly (pivoted at wrist)
    const handGroup = new THREE.Group();
    const palmGeo = this.trackGeo(new THREE.BoxGeometry(0.068, 0.034, 0.088));
    const palm = new THREE.Mesh(palmGeo, this.gloveMat);
    palm.position.set(0, 0, -0.02);
    palm.frustumCulled = false;
    handGroup.add(palm);

    // Hard knuckle plate (CT carbon shell / T wrap band)
    const knuckleGeo = this.trackGeo(new THREE.BoxGeometry(0.071, 0.016, 0.032));
    const knucklePlate = new THREE.Mesh(knuckleGeo, this.accentMat);
    knucklePlate.position.set(0, 0.014, -0.042);
    knucklePlate.frustumCulled = false;
    handGroup.add(knucklePlate);

    // Wrist velcro band
    const wristGeo = this.trackGeo(new THREE.BoxGeometry(0.066, 0.036, 0.03));
    const wristBand = new THREE.Mesh(wristGeo, this.strapMat);
    wristBand.position.set(0, 0, 0.032);
    wristBand.frustumCulled = false;
    handGroup.add(wristBand);

    // Curled Thumb
    const thumbGeo = this.trackGeo(new THREE.BoxGeometry(0.02, 0.022, 0.052));
    const thumb = new THREE.Mesh(thumbGeo, this.gloveMat);
    thumb.position.set(-sign * 0.038, 0.01, -0.032);
    thumb.rotation.set(0.35, -sign * 0.45, 0);
    thumb.frustumCulled = false;
    handGroup.add(thumb);

    // 4 Curled Fingers wrapping around handguard/grip
    const fingerMat = this.team === 'CT' ? this.gloveMat : this.forearmSkinMat;
    for (let f = 0; f < 4; f++) {
      const fx = (-0.024 + f * 0.016) * (side === 'left' ? 1 : -1);
      const proxGeo = this.trackGeo(new THREE.BoxGeometry(0.013, 0.016, 0.038));
      const prox = new THREE.Mesh(proxGeo, this.gloveMat);
      prox.position.set(fx, -0.008, -0.072);
      prox.rotation.x = 0.72;
      prox.frustumCulled = false;

      const tipGeo = this.trackGeo(new THREE.BoxGeometry(0.012, 0.014, 0.032));
      const tip = new THREE.Mesh(tipGeo, fingerMat);
      tip.name = 'finger_tip';
      tip.position.set(fx, -0.032, -0.082);
      tip.rotation.x = 1.38;
      tip.frustumCulled = false;

      handGroup.add(prox, tip);
    }

    return {
      group: armGroup,
      sleeve,
      forearm,
      cuff,
      handGroup,
      knucklePlate,
      wristAnchor: new THREE.Vector3(),
      shoulderOrigin: new THREE.Vector3(sign * 0.36, -0.35, 0.24),
    };
  }

  public setTeam(team: Team): void {
    this.team = team;
    if (team === 'CT') {
      // CT: Dark blue-grey long tactical sleeves + full-finger carbon-knuckle charcoal gloves
      this.sleeveMat.color.setHex(0x283546);
      this.gloveMat.color.setHex(0x20242c);
      this.accentMat.color.setHex(0x111317);
      this.accentMat.roughness = 0.32;
      this.accentMat.metalness = 0.55;
      this.strapMat.color.setHex(0x3a4659);
      this.leftArm.sleeve.position.z = 0.22;
      this.rightArm.sleeve.position.z = 0.22;
      this.leftArm.forearm.visible = false;
      this.rightArm.forearm.visible = false;
      this.leftArm.cuff.position.z = 0.04;
      this.rightArm.cuff.position.z = 0.04;
    } else {
      // T: Rolled-up khaki sleeves exposing forearm skin + fingerless dark gloves/wraps
      this.sleeveMat.color.setHex(0x8a7253);
      this.gloveMat.color.setHex(0x231f1e);
      this.accentMat.color.setHex(0x7c3626);
      this.accentMat.roughness = 0.78;
      this.accentMat.metalness = 0.05;
      this.strapMat.color.setHex(0x6e5940);
      this.leftArm.sleeve.position.z = 0.36;
      this.rightArm.sleeve.position.z = 0.36;
      this.leftArm.forearm.visible = true;
      this.rightArm.forearm.visible = true;
      this.leftArm.cuff.position.z = 0.2;
      this.rightArm.cuff.position.z = 0.2;
    }

    const tipMat = team === 'CT' ? this.gloveMat : this.forearmSkinMat;
    for (const arm of [this.leftArm, this.rightArm]) {
      arm.handGroup.traverse((child) => {
        if (child instanceof THREE.Mesh && child.name === 'finger_tip') {
          child.material = tipMat;
        }
      });
    }
  }

  public attachHandGroupsToRoot(root: THREE.Group): void {
    root.add(this.leftArm.handGroup, this.rightArm.handGroup);
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
    this.leftArm.handGroup.visible = visible;
    this.rightArm.handGroup.visible = visible;
  }

  /**
   * Aligns left hand to support handguard and right hand to grip pistol grip,
   * then aims forearms smoothly down toward offscreen bottom-left/bottom-right corners.
   */
  public updateAlignment(
    weaponMount: THREE.Object3D,
    leftHandLocal: [number, number, number],
    rightHandLocal: [number, number, number],
    reloadAnimPhase: number, // 0 = idle, 0..1 = reloading
    boltAnimPhase: number    // 0 = idle, 0..1 = AWM bolt cycling
  ): void {
    // 1. Left hand (support hand + reload animation)
    _tmpVec.set(leftHandLocal[0], leftHandLocal[1], leftHandLocal[2]);
    if (reloadAnimPhase > 0) {
      // Drop left hand toward mag pouch then slap back up onto receiver
      const drop = Math.sin(reloadAnimPhase * Math.PI);
      const slap = reloadAnimPhase > 0.65 ? Math.sin(((reloadAnimPhase - 0.65) / 0.35) * Math.PI) * 0.04 : 0;
      _tmpVec.y -= drop * 0.22 - slap;
      _tmpVec.z += drop * 0.14;
      _tmpVec.x -= drop * 0.04;
    }
    _targetWorld.copy(_tmpVec).applyMatrix4(weaponMount.matrix);
    this.leftArm.handGroup.position.copy(_targetWorld);
    this.leftArm.handGroup.rotation.set(0.08, 0.22, -0.58);
    this.orientForearm(this.leftArm, _targetWorld);

    // 2. Right hand (trigger grip + AWM bolt pull animation)
    _tmpVec.set(rightHandLocal[0], rightHandLocal[1], rightHandLocal[2]);
    if (boltAnimPhase > 0) {
      // Lift up and pull back to cycle bolt handle, then return
      const pull = Math.sin(boltAnimPhase * Math.PI);
      _tmpVec.y += pull * 0.09;
      _tmpVec.x += pull * 0.05;
      _tmpVec.z += pull * 0.09;
    }
    _targetWorld.copy(_tmpVec).applyMatrix4(weaponMount.matrix);
    this.rightArm.handGroup.position.copy(_targetWorld);
    this.rightArm.handGroup.rotation.set(0.15, -0.1, 0.18);
    this.orientForearm(this.rightArm, _targetWorld);
  }

  private orientForearm(arm: ArmRig, handPos: THREE.Vector3): void {
    // Position forearm root at wrist, pointing back toward offscreen shoulder corner
    arm.group.position.copy(handPos);
    _dir.subVectors(arm.shoulderOrigin, handPos).normalize();
    // Arm geometry extends along +Z from wrist, so align +Z with vector pointing to shoulder
    _quat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _dir);
    arm.group.quaternion.copy(_quat);
    // Keep elbow upright naturally
    arm.group.up.copy(_up);
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
