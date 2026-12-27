export type Team = 'CT' | 'T';
export type BotDifficulty = 'easy' | 'normal' | 'hard';
export type WeaponId = 'm4' | 'ak' | 'awm';
export type HitboxZone = 'head' | 'chest' | 'stomach' | 'limbs';
export type CrosshairStyle = 'dynamic' | 'static' | 'dot';
export type GamePhase = 'menu' | 'playing' | 'paused' | 'ended';

export interface GameSettings {
  sensitivity: number;
  volume: number;
  muted: boolean;
  crosshairStyle: CrosshairStyle;
}

export interface KillFeedItem {
  id: number;
  killerName: string;
  killerTeam: Team;
  victimName: string;
  victimTeam: Team;
  weapon: WeaponId;
  isHeadshot: boolean;
  timestamp: number;
}

export interface CombatantScoreRow {
  id: string;
  name: string;
  team: Team;
  isPlayer: boolean;
  kills: number;
  deaths: number;
  headshots: number;
  score: number;
  alive: boolean;
  weapon: WeaponId;
}

export interface RadarEntity {
  id: string;
  x: number;
  z: number;
  yaw: number;
  team: Team;
  isPlayer: boolean;
  spotted: boolean;
}

export interface DamageIndicator {
  id: number;
  angleRad: number; // Relative to player's look direction (0 = front, +PI/2 = right, PI = back)
  alpha: number;
}

export interface HitmarkerState {
  active: boolean;
  isHeadshot: boolean;
  isKill: boolean;
  alpha: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  playerTeam: Team;
  difficulty: BotDifficulty;
  ctScore: number;
  tScore: number;
  targetScore: number;
  matchElapsed: number;
  pointerLocked: boolean;

  // Player combat state
  alive: boolean;
  respawnRemaining: number;
  spawnProtected: boolean;
  hp: number;
  armor: number;
  hasHelmet: boolean;

  // Weapon state
  activeWeapon: WeaponId;
  primaryWeapon: WeaponId;
  secondaryWeapon: WeaponId;
  ammoInMag: number;
  magSize: number;
  reserveAmmo: number;
  isReloading: boolean;
  reloadProgress: number;
  scopeStage: 0 | 1 | 2;
  spreadRadiusPx: number;
  moveSpeed: number;

  // Combat feedback
  hitmarker: HitmarkerState;
  damageIndicators: DamageIndicator[];
  damageFlashAlpha: number;
  killBannerText: string | null;

  // Lists
  killFeed: KillFeedItem[];
  scoreboard: CombatantScoreRow[];
  radarEntities: RadarEntity[];
  playerPos: { x: number; z: number; yaw: number };

  // Match end
  winnerTeam: Team | null;
  mvpRow: CombatantScoreRow | null;
}
