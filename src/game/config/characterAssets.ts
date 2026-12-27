import { Team } from '../types';

export interface CharacterModelConfig {
  team: Team;
  modelUrl: string;
  targetHeight: number;
  position: [number, number, number];
  rotation: [number, number, number]; // 欧拉角（度）
  scale: number;
  weaponOffset: [number, number, number];
  weaponRotation: [number, number, number]; // 欧拉角（度）
  hideHeldWeapon?: boolean;
}

export const DEFAULT_CHARACTER_ASSET_CONFIGS: Record<Team, CharacterModelConfig> = {
  CT: {
    team: 'CT',
    modelUrl: '/models/CT.glb',
    targetHeight: 1.78,
    position: [0, 0, 0],
    rotation: [0, 180, 0],
    scale: 1,
    weaponOffset: [0.18, 1.18, -0.28],
    weaponRotation: [0, 0, 0],
    hideHeldWeapon: false,
  },
  T: {
    team: 'T',
    modelUrl: '/models/T.glb',
    targetHeight: 1.78,
    position: [0, 0, 0],
    rotation: [0, 180, 0],
    scale: 1,
    weaponOffset: [0.18, 1.18, -0.28],
    weaponRotation: [0, 0, 0],
    hideHeldWeapon: false,
  },
};

export function cloneCharacterAssetConfigs(): Record<Team, CharacterModelConfig> {
  return {
    CT: {
      ...DEFAULT_CHARACTER_ASSET_CONFIGS.CT,
      position: [...DEFAULT_CHARACTER_ASSET_CONFIGS.CT.position],
      rotation: [...DEFAULT_CHARACTER_ASSET_CONFIGS.CT.rotation],
      weaponOffset: [...DEFAULT_CHARACTER_ASSET_CONFIGS.CT.weaponOffset],
      weaponRotation: [...DEFAULT_CHARACTER_ASSET_CONFIGS.CT.weaponRotation],
    },
    T: {
      ...DEFAULT_CHARACTER_ASSET_CONFIGS.T,
      position: [...DEFAULT_CHARACTER_ASSET_CONFIGS.T.position],
      rotation: [...DEFAULT_CHARACTER_ASSET_CONFIGS.T.rotation],
      weaponOffset: [...DEFAULT_CHARACTER_ASSET_CONFIGS.T.weaponOffset],
      weaponRotation: [...DEFAULT_CHARACTER_ASSET_CONFIGS.T.weaponRotation],
    },
  };
}
