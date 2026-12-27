import { Team, WeaponId } from '../types';

export interface RecoilStep {
  pitch: number; // Upward kick in radians
  yaw: number;   // Horizontal drift in radians (positive = left, negative = right)
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortLabel: string;
  slot: 1 | 2;
  automatic: boolean;
  fireInterval: number; // Seconds between shots
  magSize: number;
  reserveMax: number;
  reloadTime: number; // Seconds
  drawTime: number;   // Seconds
  moveSpeedFactor: number; // Multiplier on base run speed

  // Damage values (armored & unarmored)
  damageArmored: {
    head: number;
    chest: number;
    stomach: number;
    limbs: number;
  };
  damageUnarmored: {
    head: number;
    chest: number;
    stomach: number;
    limbs: number;
  };

  // Accuracy & spread (radians half-angle)
  baseSpread: number;
  crouchSpread: number;
  moveSpreadFactor: number;
  airSpread: number;
  unscopedSpread?: number; // AWM hipfire penalty

  // Recoil & view kick
  recoilDecayRate: number;
  recoilPattern: RecoilStep[];
  viewPunchPitch: number;
  viewPunchYaw: number;
}

const AK_PATTERN: RecoilStep[] = [
  { pitch: 0.014, yaw: 0.000 },
  { pitch: 0.017, yaw: 0.001 },
  { pitch: 0.020, yaw: -0.002 },
  { pitch: 0.022, yaw: 0.003 },
  { pitch: 0.021, yaw: -0.005 },
  { pitch: 0.018, yaw: -0.009 },
  { pitch: 0.014, yaw: -0.013 },
  { pitch: 0.010, yaw: -0.015 },
  { pitch: 0.007, yaw: -0.008 },
  { pitch: 0.006, yaw: 0.006 },
  { pitch: 0.005, yaw: 0.015 },
  { pitch: 0.005, yaw: 0.018 },
  { pitch: 0.004, yaw: 0.014 },
  { pitch: 0.004, yaw: 0.004 },
  { pitch: 0.005, yaw: -0.012 },
  { pitch: 0.004, yaw: -0.017 },
  { pitch: 0.003, yaw: -0.015 },
  { pitch: 0.004, yaw: -0.006 },
  { pitch: 0.003, yaw: 0.010 },
  { pitch: 0.004, yaw: 0.016 },
  { pitch: 0.003, yaw: 0.014 },
  { pitch: 0.003, yaw: 0.003 },
  { pitch: 0.003, yaw: -0.011 },
  { pitch: 0.002, yaw: -0.015 },
  { pitch: 0.002, yaw: -0.010 },
  { pitch: 0.002, yaw: 0.006 },
  { pitch: 0.002, yaw: 0.014 },
  { pitch: 0.002, yaw: 0.012 },
  { pitch: 0.002, yaw: -0.004 },
  { pitch: 0.002, yaw: -0.011 },
];

const M4_PATTERN: RecoilStep[] = [
  { pitch: 0.010, yaw: 0.000 },
  { pitch: 0.012, yaw: 0.001 },
  { pitch: 0.014, yaw: 0.002 },
  { pitch: 0.015, yaw: -0.002 },
  { pitch: 0.014, yaw: -0.004 },
  { pitch: 0.012, yaw: -0.007 },
  { pitch: 0.010, yaw: -0.009 },
  { pitch: 0.008, yaw: -0.006 },
  { pitch: 0.006, yaw: 0.004 },
  { pitch: 0.005, yaw: 0.009 },
  { pitch: 0.004, yaw: 0.011 },
  { pitch: 0.004, yaw: 0.009 },
  { pitch: 0.003, yaw: 0.003 },
  { pitch: 0.003, yaw: -0.007 },
  { pitch: 0.003, yaw: -0.011 },
  { pitch: 0.003, yaw: -0.010 },
  { pitch: 0.003, yaw: -0.004 },
  { pitch: 0.002, yaw: 0.006 },
  { pitch: 0.002, yaw: 0.010 },
  { pitch: 0.002, yaw: 0.009 },
  { pitch: 0.002, yaw: 0.002 },
  { pitch: 0.002, yaw: -0.007 },
  { pitch: 0.002, yaw: -0.010 },
  { pitch: 0.002, yaw: -0.006 },
  { pitch: 0.002, yaw: 0.005 },
  { pitch: 0.002, yaw: 0.009 },
  { pitch: 0.002, yaw: 0.007 },
  { pitch: 0.002, yaw: -0.003 },
  { pitch: 0.002, yaw: -0.008 },
  { pitch: 0.002, yaw: -0.005 },
];

const AWM_PATTERN: RecoilStep[] = [
  { pitch: 0.045, yaw: 0.004 },
];

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  ak: {
    id: 'ak',
    name: 'AK-47 突击步枪',
    shortLabel: 'AK-47',
    slot: 1,
    automatic: true,
    fireInterval: 0.1, // 600 RPM
    magSize: 30,
    reserveMax: 90,
    reloadTime: 2.4,
    drawTime: 0.42,
    moveSpeedFactor: 0.9,
    damageArmored: {
      head: 111, // One-tap through helmet
      chest: 28,
      stomach: 34,
      limbs: 27,
    },
    damageUnarmored: {
      head: 143,
      chest: 36,
      stomach: 45,
      limbs: 27,
    },
    baseSpread: 0.0012,
    crouchSpread: 0.0007,
    moveSpreadFactor: 0.011,
    airSpread: 0.065,
    recoilDecayRate: 8.5,
    recoilPattern: AK_PATTERN,
    viewPunchPitch: 0.012,
    viewPunchYaw: 0.004,
  },
  m4: {
    id: 'm4',
    name: 'M4A4 战术步枪',
    shortLabel: 'M4A4',
    slot: 1,
    automatic: true,
    fireInterval: 0.09, // ~666 RPM
    magSize: 30,
    reserveMax: 90,
    reloadTime: 2.2,
    drawTime: 0.4,
    moveSpeedFactor: 0.94,
    damageArmored: {
      head: 90, // 2-shot helmet, 1-shot unarmored
      chest: 24,
      stomach: 29,
      limbs: 23,
    },
    damageUnarmored: {
      head: 128,
      chest: 33,
      stomach: 41,
      limbs: 24,
    },
    baseSpread: 0.001,
    crouchSpread: 0.0006,
    moveSpreadFactor: 0.0085,
    airSpread: 0.055,
    recoilDecayRate: 9.5,
    recoilPattern: M4_PATTERN,
    viewPunchPitch: 0.0085,
    viewPunchYaw: 0.0025,
  },
  awm: {
    id: 'awm',
    name: 'AWM 重型狙击枪',
    shortLabel: 'AWM',
    slot: 2,
    automatic: false,
    fireInterval: 1.45, // Bolt cycle strict cooldown
    magSize: 5,
    reserveMax: 20,
    reloadTime: 3.2,
    drawTime: 0.5,
    moveSpeedFactor: 0.84,
    damageArmored: {
      head: 450,
      chest: 118,
      stomach: 138,
      limbs: 85,
    },
    damageUnarmored: {
      head: 470,
      chest: 125,
      stomach: 145,
      limbs: 86,
    },
    baseSpread: 0.00018,
    crouchSpread: 0.0001,
    moveSpreadFactor: 0.032,
    airSpread: 0.14,
    unscopedSpread: 0.058,
    recoilDecayRate: 6.0,
    recoilPattern: AWM_PATTERN,
    viewPunchPitch: 0.04,
    viewPunchYaw: 0.008,
  },
};

export function getTeamPrimaryWeapon(team: Team): WeaponId {
  return team === 'CT' ? 'm4' : 'ak';
}

export function getTeamWeapons(team: Team): [WeaponId, WeaponId] {
  return [getTeamPrimaryWeapon(team), 'awm'];
}
