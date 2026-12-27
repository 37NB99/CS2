import { WeaponId } from '../types';

export interface WeaponModelConfig {
  id: 'm4' | 'ak' | 'awm';
  modelUrl: string;
  autoNormalizeSize: number; // 根据包围盒自动归一化目标长度
  position: [number, number, number]; // 第一人称 ViewModel 位置偏移
  rotation: [number, number, number]; // 欧拉角（度），解决模型朝向不一问题
  scale: number;
  muzzleOffset: [number, number, number]; // 枪口火焰/弹道起点偏移
  leftHandOffset: [number, number, number]; // 左手托举护木锚点
  rightHandOffset: [number, number, number]; // 右手握持握把锚点
  hideProceduralArms?: boolean; // 若外部模型自带手臂可一键隐藏程序化手臂
}

export const DEFAULT_WEAPON_ASSET_CONFIGS: Record<WeaponId, WeaponModelConfig> = {
  m4: {
    id: 'm4',
    modelUrl: '/models/m4.glb',
    autoNormalizeSize: 0.88,
    position: [0.24, -0.28, -0.38],
    rotation: [-10, -82, 0],
    scale: 1,
    muzzleOffset: [0, 0.042, -0.46],
    leftHandOffset: [-0.018, -0.028, -0.17],
    rightHandOffset: [0.005, -0.068, 0.135],
    hideProceduralArms: false,
  },
  ak: {
    id: 'ak',
    modelUrl: '/models/ak.glb',
    autoNormalizeSize: 0.92,
    position: [0.24, -0.215, -0.29],
    rotation: [0, -89, 0],
    scale: 1,
    muzzleOffset: [0, 0.038, -0.48],
    leftHandOffset: [-0.016, -0.024, -0.175],
    rightHandOffset: [0.004, -0.07, 0.13],
    hideProceduralArms: false,
  },
  awm: {
    id: 'awm',
    modelUrl: '/models/awm.glb',
    autoNormalizeSize: 1.15,
    position: [0.305, -0.23, -0.48],
    rotation: [-10, -85, 21],
    scale: 1,
    muzzleOffset: [0, 0.048, -0.62],
    leftHandOffset: [-0.016, -0.025, -0.19],
    rightHandOffset: [0.005, -0.062, 0.145],
    hideProceduralArms: false,
  },
};

export function cloneWeaponAssetConfigs(): Record<WeaponId, WeaponModelConfig> {
  return {
    m4: {
      ...DEFAULT_WEAPON_ASSET_CONFIGS.m4,
      position: [...DEFAULT_WEAPON_ASSET_CONFIGS.m4.position],
      rotation: [...DEFAULT_WEAPON_ASSET_CONFIGS.m4.rotation],
      muzzleOffset: [...DEFAULT_WEAPON_ASSET_CONFIGS.m4.muzzleOffset],
      leftHandOffset: [...DEFAULT_WEAPON_ASSET_CONFIGS.m4.leftHandOffset],
      rightHandOffset: [...DEFAULT_WEAPON_ASSET_CONFIGS.m4.rightHandOffset],
    },
    ak: {
      ...DEFAULT_WEAPON_ASSET_CONFIGS.ak,
      position: [...DEFAULT_WEAPON_ASSET_CONFIGS.ak.position],
      rotation: [...DEFAULT_WEAPON_ASSET_CONFIGS.ak.rotation],
      muzzleOffset: [...DEFAULT_WEAPON_ASSET_CONFIGS.ak.muzzleOffset],
      leftHandOffset: [...DEFAULT_WEAPON_ASSET_CONFIGS.ak.leftHandOffset],
      rightHandOffset: [...DEFAULT_WEAPON_ASSET_CONFIGS.ak.rightHandOffset],
    },
    awm: {
      ...DEFAULT_WEAPON_ASSET_CONFIGS.awm,
      position: [...DEFAULT_WEAPON_ASSET_CONFIGS.awm.position],
      rotation: [...DEFAULT_WEAPON_ASSET_CONFIGS.awm.rotation],
      muzzleOffset: [...DEFAULT_WEAPON_ASSET_CONFIGS.awm.muzzleOffset],
      leftHandOffset: [...DEFAULT_WEAPON_ASSET_CONFIGS.awm.leftHandOffset],
      rightHandOffset: [...DEFAULT_WEAPON_ASSET_CONFIGS.awm.rightHandOffset],
    },
  };
}
