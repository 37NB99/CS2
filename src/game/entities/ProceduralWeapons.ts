import * as THREE from 'three';
import { WeaponId } from '../types';

export function buildProceduralWeapon(weaponId: WeaponId): THREE.Group {
  const root = new THREE.Group();
  root.name = `procedural_${weaponId}`;

  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    roughness: 0.36,
    metalness: 0.78,
  });
  const darkPolymer = new THREE.MeshStandardMaterial({
    color: 0x181a1e,
    roughness: 0.72,
    metalness: 0.12,
  });
  const steel = new THREE.MeshStandardMaterial({
    color: 0x4b525c,
    roughness: 0.28,
    metalness: 0.88,
  });

  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.frustumCulled = false;
    root.add(m);
    return m;
  };

  if (weaponId === 'm4') {
    // Upper + Lower Receiver
    addPart(new THREE.BoxGeometry(0.048, 0.072, 0.25), gunmetal, 0, 0, 0.04);
    // Picatinny top rail
    addPart(new THREE.BoxGeometry(0.028, 0.016, 0.34), steel, 0, 0.044, -0.02);
    // Rear carry/iron sight & forward sight post
    addPart(new THREE.BoxGeometry(0.026, 0.026, 0.032), gunmetal, 0, 0.062, 0.11);
    addPart(new THREE.BoxGeometry(0.016, 0.042, 0.025), steel, 0, 0.056, -0.27);
    // Quad-rail Handguard
    addPart(new THREE.BoxGeometry(0.052, 0.054, 0.23), darkPolymer, 0, 0.012, -0.19);
    // Outer Barrel + Flash Hider
    addPart(new THREE.CylinderGeometry(0.011, 0.012, 0.22, 10), steel, 0, 0.014, -0.36, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.014, 0.014, 0.045, 10), gunmetal, 0, 0.014, -0.46, Math.PI / 2);
    // Curved STANAG Magazine
    addPart(new THREE.BoxGeometry(0.028, 0.145, 0.062), steel, 0, -0.092, -0.02, -0.16, 0, 0);
    // Pistol Grip
    addPart(new THREE.BoxGeometry(0.032, 0.105, 0.042), darkPolymer, 0, -0.072, 0.135, 0.28, 0, 0);
    // Crane Buttstock
    addPart(new THREE.CylinderGeometry(0.018, 0.018, 0.18, 8), steel, 0, 0.008, 0.24, Math.PI / 2);
    addPart(new THREE.BoxGeometry(0.044, 0.11, 0.14), darkPolymer, 0, -0.014, 0.29);
  } else if (weaponId === 'ak') {
    const wood = new THREE.MeshStandardMaterial({
      color: 0x7e421e,
      roughness: 0.65,
      metalness: 0.05,
    });
    const bakelite = new THREE.MeshStandardMaterial({
      color: 0x5c2b17,
      roughness: 0.52,
      metalness: 0.08,
    });

    // Stamped Receiver + Dust Cover
    addPart(new THREE.BoxGeometry(0.046, 0.068, 0.26), gunmetal, 0, 0, 0.03);
    addPart(new THREE.CylinderGeometry(0.021, 0.022, 0.23, 10, 1, false, 0, Math.PI), steel, 0, 0.034, 0.03, Math.PI / 2, 0, Math.PI / 2);
    // Wood Handguard & Gas Tube
    addPart(new THREE.BoxGeometry(0.048, 0.05, 0.20), wood, 0, 0.002, -0.18);
    addPart(new THREE.CylinderGeometry(0.013, 0.013, 0.18, 8), gunmetal, 0, 0.032, -0.18, Math.PI / 2);
    // Barrel + Front Sight Hood + Slant Brake
    addPart(new THREE.CylinderGeometry(0.011, 0.012, 0.24, 10), steel, 0, 0.01, -0.37, Math.PI / 2);
    addPart(new THREE.BoxGeometry(0.014, 0.038, 0.022), gunmetal, 0, 0.035, -0.42);
    addPart(new THREE.CylinderGeometry(0.014, 0.013, 0.038, 10), steel, 0, 0.01, -0.48, Math.PI / 2);
    // Iconic Curved AK Banana Mag
    addPart(new THREE.BoxGeometry(0.028, 0.11, 0.064), steel, 0, -0.072, -0.03, -0.18, 0, 0);
    addPart(new THREE.BoxGeometry(0.027, 0.095, 0.06), steel, 0, -0.145, -0.062, -0.42, 0, 0);
    // Pistol Grip
    addPart(new THREE.BoxGeometry(0.03, 0.10, 0.038), bakelite, 0, -0.072, 0.13, 0.3, 0, 0);
    // Wood Buttstock
    addPart(new THREE.BoxGeometry(0.042, 0.095, 0.22), wood, 0, -0.022, 0.26, 0.08, 0, 0);
  } else {
    // AWM Olive-Drab Sniper Chassis
    const olive = new THREE.MeshStandardMaterial({
      color: 0x4b5e3c,
      roughness: 0.72,
      metalness: 0.08,
    });
    const lensGlass = new THREE.MeshStandardMaterial({
      color: 0x0f2744,
      roughness: 0.12,
      metalness: 0.92,
    });

    // Chassis + Forend
    addPart(new THREE.BoxGeometry(0.054, 0.068, 0.50), olive, 0, -0.006, -0.03);
    // Heavy Fluted Barrel + Muzzle Brake
    addPart(new THREE.CylinderGeometry(0.014, 0.017, 0.44, 12), gunmetal, 0, 0.022, -0.42, Math.PI / 2);
    addPart(new THREE.BoxGeometry(0.034, 0.03, 0.058), steel, 0, 0.022, -0.63);
    // Receiver & Right-side Bolt Handle
    addPart(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 10), steel, 0, 0.026, 0.02, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.007, 0.007, 0.045, 8), steel, 0.034, 0.028, 0.07, 0, 0, Math.PI / 2);
    addPart(new THREE.SphereGeometry(0.013, 8, 8), darkPolymer, 0.055, 0.022, 0.07);
    // Scope Mounts + Telescopic Sight
    addPart(new THREE.BoxGeometry(0.024, 0.032, 0.022), darkPolymer, 0, 0.056, -0.04);
    addPart(new THREE.BoxGeometry(0.024, 0.032, 0.022), darkPolymer, 0, 0.056, 0.06);
    addPart(new THREE.CylinderGeometry(0.018, 0.018, 0.26, 12), darkPolymer, 0, 0.082, 0.01, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.025, 0.02, 0.08, 12), gunmetal, 0, 0.082, -0.14, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.022, 0.018, 0.06, 12), gunmetal, 0, 0.082, 0.14, Math.PI / 2);
    addPart(new THREE.CircleGeometry(0.022, 12), lensGlass, 0, 0.082, 0.171);
    // Short Box Mag + Pistol Grip + Thumbhole Buttstock
    addPart(new THREE.BoxGeometry(0.032, 0.082, 0.075), steel, 0, -0.062, -0.03);
    addPart(new THREE.BoxGeometry(0.034, 0.095, 0.044), olive, 0, -0.068, 0.14, 0.24, 0, 0);
    addPart(new THREE.BoxGeometry(0.046, 0.105, 0.23), olive, 0, -0.022, 0.29);
    // Folded Bipod under forend
    addPart(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 8), steel, -0.02, -0.046, -0.26, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 8), steel, 0.02, -0.046, -0.26, Math.PI / 2);
  }

  return root;
}
