import * as THREE from 'three';
import { cloneCharacterAssetConfigs, CharacterModelConfig } from '../config/characterAssets';
import { SPAWN_POINTS, SpawnPoint } from '../config/mapWaypoints';
import { cloneWeaponAssetConfigs, WeaponModelConfig } from '../config/weaponAssets';
import { getTeamPrimaryWeapon, getTeamWeapons, WEAPON_SPECS } from '../config/weapons';
import { BotCharacterModel, HitboxTag } from '../entities/BotCharacterModel';
import { BotController, BotTargetCandidate } from '../entities/BotController';
import { CharacterAssetCache } from '../entities/CharacterAssetCache';
import { WeaponViewModel } from '../entities/WeaponViewModel';
import {
  BotDifficulty,
  CombatantScoreRow,
  DamageIndicator,
  GamePhase,
  GameSettings,
  HitboxZone,
  HudSnapshot,
  KillFeedItem,
  RadarEntity,
  Team,
  WeaponId,
} from '../types';
import { DesertMap } from '../world/DesertMap';
import { EffectsManager } from '../world/EffectsManager';
import {
  BASE_RUN_SPEED,
  CharacterPhysicsState,
  getGroundHeightAt,
  STAND_EYE_HEIGHT,
  stepCharacterPhysics,
} from './Physics';
import { SoundSystem } from './SoundSystem';

const TARGET_KILLS = 50;

const CT_BOT_NAMES = ['CT-战锤', 'CT-苍鹰', 'CT-铁幕', 'CT-雪豹', 'CT-哨兵'];
const T_BOT_NAMES = ['T-赤狐', 'T-沙蝎', 'T-狂风', 'T-黑曜', 'T-夜鸦'];

const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _muzzlePos = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _upVec = new THREE.Vector3();
const _fwdVec = new THREE.Vector3();
const _toAttacker = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export class GameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onToggleCalibrator: () => void;
  private onTabHoldChange: (held: boolean) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private map: DesertMap;
  private effects: EffectsManager;
  private sound = new SoundSystem();

  private viewModel: WeaponViewModel;
  private weaponConfigs: Record<WeaponId, WeaponModelConfig> = cloneWeaponAssetConfigs();
  private characterConfigs: Record<Team, CharacterModelConfig> = cloneCharacterAssetConfigs();
  private previewCharacterModel: BotCharacterModel | null = null;
  private previewCharacterTeam: Team | null = null;

  private raycaster = new THREE.Raycaster();
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  // Game & match state
  private phase: GamePhase = 'menu';
  private playerTeam: Team = 'CT';
  private difficulty: BotDifficulty = 'normal';
  private ctScore = 0;
  private tScore = 0;
  private matchElapsed = 0;
  private winnerTeam: Team | null = null;
  private pointerLocked = false;
  private settings: GameSettings;

  // Player state
  private playerPhysics: CharacterPhysicsState = {
    x: 0,
    y: 0,
    z: -40,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    crouching: false,
    eyeHeight: STAND_EYE_HEIGHT,
  };
  private playerYaw = Math.PI;
  private playerPitch = 0;
  private playerAlive = true;
  private playerHp = 100;
  private playerArmor = 100;
  private playerHasHelmet = true;
  private playerRespawnTimer = 0;
  private playerSpawnProtect = 0;
  private playerSpawnOriginX = 0;
  private playerSpawnOriginZ = 0;
  private playerKills = 0;
  private playerDeaths = 0;
  private playerHeadshots = 0;
  private playerScore = 0;
  private playerHitboxes: THREE.Mesh[] = [];
  private playerHitboxGroup = new THREE.Group();

  // Weapons & shooting
  private primaryWeapon: WeaponId = 'm4';
  private secondaryWeapon: WeaponId = 'awm';
  private activeWeapon: WeaponId = 'm4';
  private lastWeapon: WeaponId = 'awm';
  private ammoMag: Record<WeaponId, number> = { m4: 30, ak: 30, awm: 5 };
  private ammoReserve: Record<WeaponId, number> = { m4: 90, ak: 90, awm: 20 };
  private weaponCooldown = 0;
  private awmStrictBoltCooldown = 0;
  private drawLockTimer = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private reloadDuration = 2.2;
  private scopeStage: 0 | 1 | 2 = 0;
  private sprayCount = 0;
  private recoilResetTimer = 0;
  private recoilPitchOffset = 0;
  private recoilYawOffset = 0;
  private footstepTimer = 0;

  // Input state
  private heldKeys = new Set<string>();
  private mouseDownLeft = false;
  private pendingLookX = 0;
  private pendingLookY = 0;
  private menuOrbitAngle = 0;
  private calibratorOpen = false;

  // Bots
  private bots: BotController[] = [];
  private botCandidates: BotTargetCandidate[] = [];

  // HUD feedback state
  private killFeed: KillFeedItem[] = [];
  private nextKillFeedId = 1;
  private damageIndicators: DamageIndicator[] = [];
  private nextDamageId = 1;
  private hitmarkerActive = false;
  private hitmarkerHeadshot = false;
  private hitmarkerKill = false;
  private hitmarkerAlpha = 0;
  private damageFlashAlpha = 0;
  private killBannerText: string | null = null;
  private killBannerTimer = 0;
  private hudEmitTimer = 0;
  private radarSpotTimer = 0;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    callbacks: {
      onHudUpdate: (snapshot: HudSnapshot) => void;
      onToggleCalibrator: () => void;
      onTabHoldChange: (held: boolean) => void;
    }
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onToggleCalibrator = callbacks.onToggleCalibrator;
    this.onTabHoldChange = callbacks.onTabHoldChange;

    this.sound.setVolume(this.settings.volume);
    this.sound.setMuted(this.settings.muted);

    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = false;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xdccfb7, 52, 175);

    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(75, aspect, 0.06, 280);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Extreme competitive lighting: directional sun + hemisphere sky/sand fill (no shadows, no PBR IBL)
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.75);
    sun.position.set(32, 58, 24);
    sun.castShadow = false;
    this.scene.add(sun);

    const hemi = new THREE.HemisphereLight(0xa8d8ff, 0xd8bb92, 1.15);
    this.scene.add(hemi);

    const maxAniso = Math.min(2, this.renderer.capabilities.getMaxAnisotropy());
    this.map = new DesertMap(maxAniso);
    this.scene.add(this.map.group);

    this.effects = new EffectsManager(this.scene);

    this.viewModel = new WeaponViewModel(this.playerTeam, this.weaponConfigs);
    this.camera.add(this.viewModel.root);
    this.viewModel.root.visible = false; // Hidden on main menu

    this.buildPlayerHitboxes();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHudSnapshot();
    this.clock.start();
    this.startLoop();
  }

  private buildPlayerHitboxes(): void {
    const mat = new THREE.MeshBasicMaterial({ visible: false });
    const add = (geo: THREE.BufferGeometry, y: number, zone: HitboxZone) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(0, y, 0);
      m.userData = { actorId: 'player', zone } satisfies HitboxTag;
      this.playerHitboxGroup.add(m);
      this.playerHitboxes.push(m);
    };
    add(new THREE.SphereGeometry(0.18, 8, 8), 1.56, 'head');
    add(new THREE.BoxGeometry(0.46, 0.42, 0.32), 1.22, 'chest');
    add(new THREE.BoxGeometry(0.44, 0.28, 0.30), 0.88, 'stomach');
    add(new THREE.BoxGeometry(0.46, 0.72, 0.30), 0.36, 'limbs');
    this.scene.add(this.playerHitboxGroup);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('wheel', this.handleWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('wheel', this.handleWheel);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
  }

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleWindowBlur = (): void => {
    this.heldKeys.clear();
    this.mouseDownLeft = false;
    this.onTabHoldChange(false);
  };

  private handlePointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLocked = locked;
    if (!locked) {
      this.heldKeys.clear();
      this.mouseDownLeft = false;
      this.onTabHoldChange(false);
      if (this.phase === 'playing' && !this.calibratorOpen) {
        this.phase = 'paused';
      }
    }
    this.emitHudSnapshot();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'F8') {
      e.preventDefault();
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.toggleCalibratorFromEngine();
      }
      return;
    }

    if (e.code === 'Tab') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        e.preventDefault();
        this.onTabHoldChange(true);
      }
      return;
    }

    if (this.phase !== 'playing') return;

    this.heldKeys.add(e.code);

    if (e.repeat) return;

    if (e.code === 'Digit1') {
      this.switchWeapon(this.primaryWeapon);
    } else if (e.code === 'Digit2') {
      this.switchWeapon(this.secondaryWeapon);
    } else if (e.code === 'KeyQ') {
      this.switchWeapon(this.lastWeapon);
    } else if (e.code === 'KeyR') {
      this.startReload();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
    if (e.code === 'Tab') {
      this.onTabHoldChange(false);
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing' || !this.pointerLocked || !this.playerAlive) return;
    if (Math.abs(e.deltaY) < 4) return;
    const next = this.activeWeapon === this.primaryWeapon ? this.secondaryWeapon : this.primaryWeapon;
    this.switchWeapon(next);
  };

  private handleMouseDown = (e: MouseEvent): void => {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    if (!this.pointerLocked) {
      if (!this.calibratorOpen) {
        this.requestPointerLock();
      }
      return;
    }
    if (!this.playerAlive) return;

    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.tryPlayerFire();
    } else if (e.button === 2) {
      if (this.activeWeapon === 'awm' && this.drawLockTimer <= 0 && this.awmStrictBoltCooldown <= 0 && !this.isReloading) {
        const nextStage = ((this.scopeStage + 1) % 3) as 0 | 1 | 2;
        this.setScopeStage(nextStage);
        this.sound.playScopeZoom(nextStage);
      }
    }
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.mouseDownLeft = false;
    }
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing' || !this.pointerLocked || !this.playerAlive) return;
    const zoomScale = this.scopeStage === 2 ? 0.28 : this.scopeStage === 1 ? 0.52 : 1.0;
    const sens = 0.0022 * this.settings.sensitivity * zoomScale;
    this.playerYaw -= e.movementX * sens;
    this.playerPitch -= e.movementY * sens;
    this.playerPitch = Math.max(-1.48, Math.min(1.48, this.playerPitch));

    this.pendingLookX += e.movementX;
    this.pendingLookY += e.movementY;
  };

  private toggleCalibratorFromEngine(): void {
    this.calibratorOpen = !this.calibratorOpen;
    if (this.calibratorOpen) {
      if (document.pointerLockElement) document.exitPointerLock();
      this.phase = 'paused';
    } else {
      this.setCharacterPreview(null);
    }
    this.onToggleCalibrator();
    this.emitHudSnapshot();
  }

  public setCalibratorOpen(open: boolean): void {
    this.calibratorOpen = open;
    if (open && document.pointerLockElement) {
      document.exitPointerLock();
      if (this.phase === 'playing') this.phase = 'paused';
    } else if (!open) {
      this.setCharacterPreview(null);
    }
    this.emitHudSnapshot();
  }

  public requestPointerLock(): void {
    this.sound.unlock();
    try {
      this.renderer.domElement.requestPointerLock();
    } catch {
      // Safe no-op if browser blocks lock
    }
  }

  public resumeGame(): void {
    if (this.phase === 'paused') {
      this.calibratorOpen = false;
      this.setCharacterPreview(null);
      this.phase = 'playing';
      this.requestPointerLock();
      this.emitHudSnapshot();
    }
  }

  public returnToMenu(): void {
    if (document.pointerLockElement) document.exitPointerLock();
    this.setCharacterPreview(null);
    this.clearBots();
    this.effects.clearAll();
    this.phase = 'menu';
    this.viewModel.root.visible = false;
    this.setScopeStage(0);
    this.emitHudSnapshot();
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
    this.sound.setVolume(next.volume);
    this.sound.setMuted(next.muted);
  }

  // Calibration API for F8 Panel
  public getWeaponConfigs(): Record<WeaponId, WeaponModelConfig> {
    return this.weaponConfigs;
  }

  public updateWeaponConfig(weaponId: WeaponId, partial: Partial<WeaponModelConfig>): void {
    this.weaponConfigs[weaponId] = {
      ...this.weaponConfigs[weaponId],
      ...partial,
    };
    this.viewModel.updateConfigs(this.weaponConfigs);
  }

  public setCalibrationMuzzleMarker(visible: boolean): void {
    this.viewModel.setMuzzleMarkerVisible(visible);
  }

  public async uploadCustomWeaponGlb(weaponId: WeaponId, file: File): Promise<{ ok: boolean; message: string }> {
    const res = await this.viewModel.loadCustomGlbFile(weaponId, file);
    return res;
  }

  public resetWeaponToProcedural(weaponId: WeaponId): void {
    this.viewModel.resetToProcedural(weaponId);
  }

  public switchCalibrationPreviewWeapon(weaponId: WeaponId): void {
    if (this.activeWeapon !== weaponId) {
      this.activeWeapon = weaponId;
      this.setScopeStage(0);
      this.viewModel.setWeapon(weaponId);
      this.emitHudSnapshot();
    }
  }

  // Character Calibration API for F8 Panel
  public getCharacterConfigs(): Record<Team, CharacterModelConfig> {
    return this.characterConfigs;
  }

  public updateCharacterConfig(team: Team, partial: Partial<CharacterModelConfig>): void {
    this.characterConfigs[team] = {
      ...this.characterConfigs[team],
      ...partial,
    };
    const cfg = this.characterConfigs[team];
    for (const bot of this.bots) {
      if (bot.team === team) {
        bot.model.applyConfig(cfg);
      }
    }
    if (this.previewCharacterModel && this.previewCharacterTeam === team) {
      this.previewCharacterModel.applyConfig(cfg);
    }
  }

  public async uploadCustomCharacterGlb(
    team: Team,
    file: File
  ): Promise<{ ok: boolean; message: string }> {
    const cfg = this.characterConfigs[team];
    const res = await CharacterAssetCache.loadCustomFile(team, file, cfg.targetHeight);
    if (res.ok) {
      for (const bot of this.bots) {
        if (bot.team === team) {
          void bot.model.loadSharedGlbModel();
        }
      }
      if (this.previewCharacterModel && this.previewCharacterTeam === team) {
        void this.previewCharacterModel.loadSharedGlbModel();
      }
    }
    return res;
  }

  public resetCharacterToProcedural(team: Team): void {
    CharacterAssetCache.disableCustomForTeam(team);
    for (const bot of this.bots) {
      if (bot.team === team) {
        bot.model.revertToProcedural();
      }
    }
    if (this.previewCharacterModel && this.previewCharacterTeam === team) {
      this.previewCharacterModel.revertToProcedural();
    }
  }

  public setCharacterPreview(team: Team | null): void {
    if (this.previewCharacterModel) {
      this.scene.remove(this.previewCharacterModel.group);
      this.previewCharacterModel.dispose();
      this.previewCharacterModel = null;
      this.previewCharacterTeam = null;
    }
    if (!team) return;

    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);
    const rightX = Math.cos(this.playerYaw);
    const rightZ = -Math.sin(this.playerYaw);
    const px = this.playerPhysics.x + fwdX * 2.55 - rightX * 0.48;
    const pz = this.playerPhysics.z + fwdZ * 2.55 - rightZ * 0.48;
    const py = getGroundHeightAt(px, pz, this.playerPhysics.y + 1.0, this.map.colliders, this.map.ramps);

    const preview = new BotCharacterModel(
      `preview_${team}`,
      team,
      team === 'CT' ? 'm4' : 'ak',
      this.characterConfigs[team]
    );
    preview.updateVisual(px, py, pz, this.playerYaw + Math.PI, 0, false, true, 0.016);
    this.previewCharacterModel = preview;
    this.previewCharacterTeam = team;
    this.scene.add(preview.group);
  }

  public startMatch(playerTeam: Team, difficulty: BotDifficulty): void {
    this.sound.unlock();
    CharacterAssetCache.clearMissingUrls();
    this.setCharacterPreview(null);
    this.playerTeam = playerTeam;
    this.difficulty = difficulty;
    this.ctScore = 0;
    this.tScore = 0;
    this.matchElapsed = 0;
    this.winnerTeam = null;
    this.killFeed = [];
    this.damageIndicators = [];
    this.killBannerText = null;
    this.effects.clearAll();
    this.clearBots();

    // Reset player stats & faction weapons
    this.playerKills = 0;
    this.playerDeaths = 0;
    this.playerHeadshots = 0;
    this.playerScore = 0;
    const [p1, p2] = getTeamWeapons(playerTeam);
    this.primaryWeapon = p1;
    this.secondaryWeapon = p2;
    this.activeWeapon = p1;
    this.lastWeapon = p2;
    this.ammoMag = { m4: 30, ak: 30, awm: 5 };
    this.ammoReserve = { m4: 90, ak: 90, awm: 20 };

    this.viewModel.setTeam(playerTeam);
    this.viewModel.setWeapon(this.activeWeapon);
    this.viewModel.root.visible = true;

    this.spawnPlayer();

    // Spawn 9 AI Bots (4 allies + 5 enemies)
    const allyCount = 4;
    const enemyCount = 5;
    const enemyTeam: Team = playerTeam === 'CT' ? 'T' : 'CT';

    const allyNames = (playerTeam === 'CT' ? CT_BOT_NAMES : T_BOT_NAMES).slice(0, allyCount);
    const enemyNames = (enemyTeam === 'CT' ? CT_BOT_NAMES : T_BOT_NAMES).slice(0, enemyCount);

    // Designate 1 sniper on ally team (player also has AWM) and 2 snipers on enemy team
    allyNames.forEach((name, idx) => {
      const sp = this.pickSafestSpawn(playerTeam);
      const bot = new BotController(
        `bot_ally_${idx}`,
        name,
        playerTeam,
        idx === 0, // 1 AWM mid-holder
        sp.x,
        sp.y,
        sp.z,
        sp.yaw,
        this.characterConfigs[playerTeam]
      );
      this.bots.push(bot);
      this.scene.add(bot.model.group);
    });

    enemyNames.forEach((name, idx) => {
      const sp = this.pickSafestSpawn(enemyTeam);
      const bot = new BotController(
        `bot_enemy_${idx}`,
        name,
        enemyTeam,
        idx < 2, // 1-2 AWM mid-holders
        sp.x,
        sp.y,
        sp.z,
        sp.yaw,
        this.characterConfigs[enemyTeam]
      );
      this.bots.push(bot);
      this.scene.add(bot.model.group);
    });

    this.calibratorOpen = false;
    this.phase = 'playing';
    this.requestPointerLock();
    this.emitHudSnapshot();
  }

  private clearBots(): void {
    for (const bot of this.bots) {
      this.scene.remove(bot.model.group);
      bot.dispose();
    }
    this.bots = [];
  }

  private pickSafestSpawn(team: Team): SpawnPoint {
    const teamSpawns = SPAWN_POINTS.filter((s) => s.team === team);
    let best = teamSpawns[0];
    let bestMinDist = -1;

    for (const sp of teamSpawns) {
      let minEnemyDist = Infinity;
      // Check against enemy bots
      for (const b of this.bots) {
        if (!b.alive || b.team === team) continue;
        const d = Math.hypot(b.physics.x - sp.x, b.physics.z - sp.z);
        if (d < minEnemyDist) minEnemyDist = d;
      }
      // Check against player if enemy
      if (this.playerAlive && this.playerTeam !== team) {
        const d = Math.hypot(this.playerPhysics.x - sp.x, this.playerPhysics.z - sp.z);
        if (d < minEnemyDist) minEnemyDist = d;
      }
      // Small jitter so teammates don't stack on identical coordinates
      const score = minEnemyDist + Math.random() * 4.5;
      if (score > bestMinDist) {
        bestMinDist = score;
        best = sp;
      }
    }
    return best;
  }

  private spawnPlayer(): void {
    const sp = this.pickSafestSpawn(this.playerTeam);
    this.playerPhysics.x = sp.x;
    this.playerPhysics.y = sp.y;
    this.playerPhysics.z = sp.z;
    this.playerPhysics.vx = 0;
    this.playerPhysics.vy = 0;
    this.playerPhysics.vz = 0;
    this.playerPhysics.grounded = true;
    this.playerPhysics.crouching = false;
    this.playerPhysics.eyeHeight = STAND_EYE_HEIGHT;

    this.playerYaw = sp.yaw;
    this.playerPitch = 0;
    this.playerAlive = true;
    this.playerHp = 100;
    this.playerArmor = 100;
    this.playerHasHelmet = true;
    this.playerRespawnTimer = 0;
    this.playerSpawnProtect = 1.5;
    this.playerSpawnOriginX = sp.x;
    this.playerSpawnOriginZ = sp.z;

    this.ammoMag[this.primaryWeapon] = WEAPON_SPECS[this.primaryWeapon].magSize;
    this.ammoMag[this.secondaryWeapon] = WEAPON_SPECS[this.secondaryWeapon].magSize;
    this.ammoReserve[this.primaryWeapon] = WEAPON_SPECS[this.primaryWeapon].reserveMax;
    this.ammoReserve[this.secondaryWeapon] = WEAPON_SPECS[this.secondaryWeapon].reserveMax;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.weaponCooldown = 0.25;
    this.awmStrictBoltCooldown = 0;
    this.sprayCount = 0;
    this.recoilPitchOffset = 0;
    this.recoilYawOffset = 0;
    this.setScopeStage(0);
    this.viewModel.root.visible = true;
  }

  private setScopeStage(stage: 0 | 1 | 2): void {
    this.scopeStage = stage;
    const targetFov = stage === 2 ? 16 : stage === 1 ? 36 : 75;
    this.camera.fov = targetFov;
    this.camera.updateProjectionMatrix();
    this.viewModel.setScopedHidden(stage > 0);
  }

  private switchWeapon(nextWeapon: WeaponId): void {
    if (!this.playerAlive) return;
    if (nextWeapon === this.activeWeapon) return;
    if (nextWeapon !== this.primaryWeapon && nextWeapon !== this.secondaryWeapon) return;

    this.lastWeapon = this.activeWeapon;
    this.activeWeapon = nextWeapon;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.viewModel.cancelReload();
    this.setScopeStage(0);
    this.sprayCount = 0;
    this.drawLockTimer = WEAPON_SPECS[nextWeapon].drawTime;
    this.viewModel.setWeapon(nextWeapon);
    this.sound.playWeaponSwitch();
    this.emitHudSnapshot();
  }

  private startReload(): void {
    if (!this.playerAlive || this.isReloading) return;
    const spec = WEAPON_SPECS[this.activeWeapon];
    const currentMag = this.ammoMag[this.activeWeapon];
    const reserve = this.ammoReserve[this.activeWeapon];
    if (currentMag >= spec.magSize || reserve <= 0) return;

    this.setScopeStage(0);
    this.isReloading = true;
    this.reloadDuration = spec.reloadTime;
    this.reloadTimer = spec.reloadTime;
    this.viewModel.triggerReload(spec.reloadTime);
    this.sound.playReload(spec.reloadTime);
  }

  private getCurrentSpreadRadians(): number {
    const spec = WEAPON_SPECS[this.activeWeapon];
    const horizSpeed = Math.hypot(this.playerPhysics.vx, this.playerPhysics.vz);

    if (!this.playerPhysics.grounded) {
      return spec.airSpread;
    }

    if (this.activeWeapon === 'awm') {
      if (this.scopeStage === 0) {
        return (spec.unscopedSpread ?? 0.055) + horizSpeed * 0.008;
      }
      const base = this.playerPhysics.crouching ? spec.crouchSpread : spec.baseSpread;
      return base + horizSpeed * spec.moveSpreadFactor;
    }

    const base = this.playerPhysics.crouching ? spec.crouchSpread : spec.baseSpread;
    // Counter-strafe sweet spot: speed < 1.1 m/s gives almost zero movement spread!
    const moveRatio = Math.max(0, horizSpeed - 0.85);
    const sprayAdd = Math.min(0.022, this.sprayCount * 0.0014);
    return base + moveRatio * spec.moveSpreadFactor + sprayAdd;
  }

  private tryPlayerFire(): void {
    if (!this.playerAlive || this.phase !== 'playing' || !this.pointerLocked) return;
    if (this.drawLockTimer > 0 || this.weaponCooldown > 0 || this.isReloading) return;
    if (this.activeWeapon === 'awm' && this.awmStrictBoltCooldown > 0) return;

    const spec = WEAPON_SPECS[this.activeWeapon];
    if (this.ammoMag[this.activeWeapon] <= 0) {
      this.startReload();
      return;
    }

    // Firing cancels spawn protection immediately
    this.playerSpawnProtect = 0;

    this.ammoMag[this.activeWeapon]--;
    this.weaponCooldown = spec.fireInterval;
    if (this.activeWeapon === 'awm') {
      this.awmStrictBoltCooldown = spec.fireInterval;
    }

    // Calculate direction with spread + current recoil
    const spread = this.getCurrentSpreadRadians();
    const angle = Math.random() * Math.PI * 2;
    const rad = Math.random() * spread;

    _rayOrigin.copy(this.camera.position);
    this.camera.getWorldDirection(_rayDir);
    _rightVec.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    _upVec.set(0, 1, 0).applyQuaternion(this.camera.quaternion);

    _rayDir.addScaledVector(_rightVec, Math.cos(angle) * rad);
    _rayDir.addScaledVector(_upVec, Math.sin(angle) * rad);
    _rayDir.normalize();

    // Apply recoil pattern kick
    const stepIdx = Math.max(0, Math.min(Math.floor(this.sprayCount), spec.recoilPattern.length - 1));
    const step = spec.recoilPattern[stepIdx] ?? spec.recoilPattern[0];
    const crouchScale = this.playerPhysics.crouching ? 0.72 : 1.0;
    this.recoilPitchOffset += step.pitch * crouchScale;
    this.recoilYawOffset += step.yaw * crouchScale;
    this.playerPitch = Math.max(-1.48, Math.min(1.48, this.playerPitch + step.pitch * 0.48 * crouchScale));
    this.playerYaw += step.yaw * 0.38 * crouchScale;
    this.sprayCount++;
    this.recoilResetTimer = 0.38;

    // Visual & Audio feedback
    const isSniper = this.activeWeapon === 'awm';
    this.sound.playGunshot(this.activeWeapon, 0, 0);
    this.viewModel.triggerFire(isSniper);

    // Shell casing
    this.viewModel.getMuzzleWorldPosition(_muzzlePos);
    const casingOrigin = _muzzlePos.clone().addScaledVector(_rayDir, -0.25);
    this.effects.spawnShellCasing(casingOrigin, _rightVec, _upVec);

    // AWM auto-unscope & bolt-cycle animation
    if (isSniper) {
      if (this.scopeStage > 0) {
        this.setScopeStage(0);
      }
      this.viewModel.triggerBoltCycle();
    }

    this.resolveHitscanShot('player', this.playerTeam, this.activeWeapon, _rayOrigin, _rayDir, _muzzlePos, true);

    if (this.ammoMag[this.activeWeapon] === 0 && this.ammoReserve[this.activeWeapon] > 0) {
      this.startReload();
    }
  }

  private resolveHitscanShot(
    shooterId: string,
    shooterTeam: Team,
    weapon: WeaponId,
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    tracerStart: THREE.Vector3,
    isPlayerShooter: boolean
  ): void {
    this.raycaster.set(origin, dir);
    this.raycaster.near = 0.05;
    this.raycaster.far = 160;

    // 1. Closest static world obstacle hit
    const worldHits = this.raycaster.intersectObjects(this.map.hitMeshes, false);
    const worldDist = worldHits.length > 0 ? worldHits[0].distance : 160;

    // 2. Collect enemy hitboxes
    const hitboxPool: THREE.Mesh[] = [];
    for (const b of this.bots) {
      if (b.alive && b.team !== shooterTeam) {
        hitboxPool.push(...b.model.hitboxes);
      }
    }
    if (this.playerAlive && this.playerTeam !== shooterTeam) {
      hitboxPool.push(...this.playerHitboxes);
    }

    const actorHits = this.raycaster.intersectObjects(hitboxPool, false);
    let chosenHit: THREE.Intersection | null = null;
    for (const h of actorHits) {
      if (h.distance < worldDist) {
        chosenHit = h;
        break;
      }
    }

    if (chosenHit) {
      const tag = chosenHit.object.userData as HitboxTag;
      this.effects.spawnTracer(tracerStart, chosenHit.point, weapon === 'awm');
      const normal = chosenHit.face ? chosenHit.face.normal : dir.clone().negate();
      this.effects.spawnImpact(chosenHit.point, normal, true);
      this.applyDamage(shooterId, shooterTeam, tag.actorId, tag.zone, weapon, origin, isPlayerShooter);
    } else if (worldHits.length > 0) {
      const wh = worldHits[0];
      this.effects.spawnTracer(tracerStart, wh.point, weapon === 'awm');
      const normal = wh.face
        ? wh.face.normal.clone().transformDirection(wh.object.matrixWorld)
        : dir.clone().negate();
      this.effects.spawnImpact(wh.point, normal, false);
    } else {
      const farEnd = origin.clone().addScaledVector(dir, 90);
      this.effects.spawnTracer(tracerStart, farEnd, weapon === 'awm');
    }
  }

  private applyDamage(
    attackerId: string,
    attackerTeam: Team,
    victimId: string,
    zone: HitboxZone,
    weapon: WeaponId,
    attackerPos: THREE.Vector3,
    isPlayerAttacker: boolean
  ): void {
    const spec = WEAPON_SPECS[weapon];
    const isHeadshot = zone === 'head';

    if (victimId === 'player') {
      if (!this.playerAlive || this.playerSpawnProtect > 0) return;

      const armored = zone === 'head' ? this.playerHasHelmet && this.playerArmor > 0 : this.playerArmor > 0;
      const dmg = armored ? spec.damageArmored[zone] : spec.damageUnarmored[zone];
      if (this.playerArmor > 0) {
        this.playerArmor = Math.max(0, this.playerArmor - Math.round(dmg * 0.35));
      }
      this.playerHp = Math.max(0, this.playerHp - dmg);
      this.damageFlashAlpha = 0.72;
      this.sound.playTakeDamage(armored);

      // Compute directional indicator relative to player's forward look
      _toAttacker.set(attackerPos.x - this.playerPhysics.x, 0, attackerPos.z - this.playerPhysics.z).normalize();
      _fwdVec.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
      _rightVec.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
      const fwdDot = _toAttacker.dot(_fwdVec);
      const rightDot = _toAttacker.dot(_rightVec);
      const relAngle = Math.atan2(rightDot, fwdDot);
      this.damageIndicators.push({ id: this.nextDamageId++, angleRad: relAngle, alpha: 1.0 });

      if (this.playerHp <= 0) {
        this.handleCombatantKilled(attackerId, attackerTeam, 'player', this.playerTeam, weapon, isHeadshot);
      }
      return;
    }

    const victimBot = this.bots.find((b) => b.id === victimId);
    if (!victimBot || !victimBot.alive || victimBot.spawnProtectTimer > 0) return;

    const armored = zone === 'head' ? victimBot.hasHelmet && victimBot.armor > 0 : victimBot.armor > 0;
    const dmg = armored ? spec.damageArmored[zone] : spec.damageUnarmored[zone];
    if (victimBot.armor > 0) {
      victimBot.armor = Math.max(0, victimBot.armor - Math.round(dmg * 0.35));
    }
    victimBot.hp = Math.max(0, victimBot.hp - dmg);
    victimBot.spottedTimer = 2.0;

    const killed = victimBot.hp <= 0;
    if (isPlayerAttacker) {
      this.hitmarkerActive = true;
      this.hitmarkerHeadshot = isHeadshot;
      this.hitmarkerKill = killed;
      this.hitmarkerAlpha = 1.0;
      this.sound.playHitmarker(isHeadshot, killed);
    }

    if (killed) {
      this.handleCombatantKilled(attackerId, attackerTeam, victimBot.id, victimBot.team, weapon, isHeadshot);
    }
  }

  private getCombatantName(id: string): string {
    if (id === 'player') return '我（玩家）';
    return this.bots.find((b) => b.id === id)?.name ?? '未知单位';
  }

  private handleCombatantKilled(
    killerId: string,
    killerTeam: Team,
    victimId: string,
    victimTeam: Team,
    weapon: WeaponId,
    isHeadshot: boolean
  ): void {
    // Update killer score
    if (killerId === 'player') {
      this.playerKills++;
      if (isHeadshot) this.playerHeadshots++;
      this.playerScore += isHeadshot ? 3 : 2;
      this.killBannerText = isHeadshot ? `爆头击杀 ${this.getCombatantName(victimId)}` : `击杀 ${this.getCombatantName(victimId)}`;
      this.killBannerTimer = 1.9;
    } else {
      const kb = this.bots.find((b) => b.id === killerId);
      if (kb) {
        kb.kills++;
        if (isHeadshot) kb.headshots++;
        kb.score += isHeadshot ? 3 : 2;
      }
    }

    // Update victim state (2s death countdown)
    if (victimId === 'player') {
      this.playerDeaths++;
      this.playerAlive = false;
      this.playerRespawnTimer = 2.0;
      this.setScopeStage(0);
      this.viewModel.root.visible = false;
      this.mouseDownLeft = false;
    } else {
      const vb = this.bots.find((b) => b.id === victimId);
      if (vb) {
        vb.deaths++;
        vb.alive = false;
        vb.respawnTimer = 2.0;
      }
    }

    // Team score
    if (killerTeam === 'CT') this.ctScore++;
    else this.tScore++;

    // Kill Feed
    this.killFeed.unshift({
      id: this.nextKillFeedId++,
      killerName: this.getCombatantName(killerId),
      killerTeam,
      victimName: this.getCombatantName(victimId),
      victimTeam,
      weapon,
      isHeadshot,
      timestamp: this.matchElapsed,
    });
    if (this.killFeed.length > 6) this.killFeed.pop();

    // Check 50-kill victory condition
    if (this.ctScore >= TARGET_KILLS || this.tScore >= TARGET_KILLS) {
      this.winnerTeam = this.ctScore >= TARGET_KILLS ? 'CT' : 'T';
      this.phase = 'ended';
      this.mouseDownLeft = false;
      if (document.pointerLockElement) document.exitPointerLock();
      this.emitHudSnapshot();
    }
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);

      this.stepSimulation(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepSimulation(dt: number): void {
    if (this.phase === 'menu') {
      // Atmospheric camera orbit over sunlit desert arena
      this.menuOrbitAngle += dt * 0.14;
      const r = 24;
      this.camera.position.set(
        Math.cos(this.menuOrbitAngle) * r,
        11.5,
        Math.sin(this.menuOrbitAngle) * r * 1.15
      );
      this.camera.lookAt(0, 1.5, 0);
      return;
    }

    if (this.phase === 'ended') {
      this.effects.update(dt);
      return;
    }

    // Even when paused (e.g. F8 calibrator open), keep ViewModel gentle idle alive
    if (this.phase === 'paused') {
      this.viewModel.update(dt, 0, true, 0, 0);
      return;
    }

    this.matchElapsed += dt;
    this.effects.update(dt);

    // Decay HUD feedback timers
    if (this.hitmarkerAlpha > 0) {
      this.hitmarkerAlpha = Math.max(0, this.hitmarkerAlpha - dt * 4.5);
      if (this.hitmarkerAlpha === 0) this.hitmarkerActive = false;
    }
    if (this.damageFlashAlpha > 0) {
      this.damageFlashAlpha = Math.max(0, this.damageFlashAlpha - dt * 2.4);
    }
    if (this.killBannerTimer > 0) {
      this.killBannerTimer = Math.max(0, this.killBannerTimer - dt);
      if (this.killBannerTimer === 0) this.killBannerText = null;
    }
    for (let i = this.damageIndicators.length - 1; i >= 0; i--) {
      this.damageIndicators[i].alpha -= dt * 0.85;
      if (this.damageIndicators[i].alpha <= 0) this.damageIndicators.splice(i, 1);
    }

    // Update player
    this.stepPlayer(dt);

    // Update Bots
    this.stepBots(dt);

    // Push throttled HUD snapshot (~20Hz)
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05) {
      this.hudEmitTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private stepPlayer(dt: number): void {
    if (!this.playerAlive) {
      this.playerRespawnTimer -= dt;
      // Gentle overhead death camera
      this.camera.position.set(this.playerPhysics.x, this.playerPhysics.y + 3.2, this.playerPhysics.z + 2.4);
      this.camera.lookAt(this.playerPhysics.x, this.playerPhysics.y + 0.6, this.playerPhysics.z);
      if (this.playerRespawnTimer <= 0) {
        this.spawnPlayer();
      }
      return;
    }

    // Cooldowns
    if (this.weaponCooldown > 0) this.weaponCooldown = Math.max(0, this.weaponCooldown - dt);
    if (this.awmStrictBoltCooldown > 0) this.awmStrictBoltCooldown = Math.max(0, this.awmStrictBoltCooldown - dt);
    if (this.drawLockTimer > 0) this.drawLockTimer = Math.max(0, this.drawLockTimer - dt);

    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        this.reloadTimer = 0;
        const spec = WEAPON_SPECS[this.activeWeapon];
        const needed = spec.magSize - this.ammoMag[this.activeWeapon];
        const transfer = Math.min(needed, this.ammoReserve[this.activeWeapon]);
        this.ammoMag[this.activeWeapon] += transfer;
        this.ammoReserve[this.activeWeapon] -= transfer;
      }
    }

    // Recoil recovery
    if (this.recoilResetTimer > 0) {
      this.recoilResetTimer -= dt;
    } else {
      this.sprayCount = Math.max(0, this.sprayCount - dt * 18);
    }
    const spec = WEAPON_SPECS[this.activeWeapon];
    const decay = 1 - Math.exp(-spec.recoilDecayRate * dt);
    this.recoilPitchOffset += (0 - this.recoilPitchOffset) * decay;
    this.recoilYawOffset += (0 - this.recoilYawOffset) * decay;

    // Spawn protection expiry
    if (this.playerSpawnProtect > 0) {
      this.playerSpawnProtect = Math.max(0, this.playerSpawnProtect - dt);
      const moved = Math.hypot(
        this.playerPhysics.x - this.playerSpawnOriginX,
        this.playerPhysics.z - this.playerSpawnOriginZ
      );
      if (moved > 2.2) this.playerSpawnProtect = 0;
    }

    // Automatic firing when mouse held
    if (this.mouseDownLeft && spec.automatic) {
      this.tryPlayerFire();
    }

    // Movement input
    const forward = (this.heldKeys.has('KeyW') ? 1 : 0) - (this.heldKeys.has('KeyS') ? 1 : 0);
    const strafe = (this.heldKeys.has('KeyD') ? 1 : 0) - (this.heldKeys.has('KeyA') ? 1 : 0);
    const sinY = Math.sin(this.playerYaw);
    const cosY = Math.cos(this.playerYaw);

    const wishX = -sinY * forward + cosY * strafe;
    const wishZ = -cosY * forward - sinY * strafe;

    const walking = this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight');
    const crouching = this.heldKeys.has('ControlLeft') || this.heldKeys.has('ControlRight');
    const jumping = this.heldKeys.has('Space');

    let maxSpeed = BASE_RUN_SPEED * spec.moveSpeedFactor;
    if (crouching) maxSpeed *= 0.44;
    else if (walking) maxSpeed *= 0.52;
    else if (this.scopeStage > 0) maxSpeed *= 0.58;

    stepCharacterPhysics(
      this.playerPhysics,
      wishX,
      wishZ,
      maxSpeed,
      jumping,
      crouching,
      dt,
      this.map.colliders,
      this.map.ramps
    );

    // Sync player hitboxes for bot raycasts
    this.playerHitboxGroup.position.set(this.playerPhysics.x, this.playerPhysics.y, this.playerPhysics.z);
    this.playerHitboxGroup.scale.y = crouching ? 0.72 : 1;

    // Footstep sound (silent when walking or crouching)
    const horizSpeed = Math.hypot(this.playerPhysics.vx, this.playerPhysics.vz);
    if (this.playerPhysics.grounded && horizSpeed > 1.8 && !walking && !crouching) {
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = 0.36;
        this.sound.playFootstep(false);
      }
    }

    // Update camera position & orientation
    this.camera.position.set(
      this.playerPhysics.x,
      this.playerPhysics.y + this.playerPhysics.eyeHeight,
      this.playerPhysics.z
    );
    this.camera.rotation.y = this.playerYaw + this.recoilYawOffset * 0.25;
    this.camera.rotation.x = Math.max(-1.5, Math.min(1.5, this.playerPitch + this.recoilPitchOffset * 0.32));

    this.viewModel.update(
      dt,
      horizSpeed,
      this.playerPhysics.grounded,
      this.pendingLookX,
      this.pendingLookY
    );
    this.pendingLookX = 0;
    this.pendingLookY = 0;
  }

  private stepBots(dt: number): void {
    // Update reusable candidate pool in-place (zero per-frame array/object allocation)
    const needed = this.bots.length + 1;
    while (this.botCandidates.length < needed) {
      this.botCandidates.push({
        id: '',
        team: 'CT',
        alive: false,
        spawnProtected: false,
        x: 0,
        y: 0,
        z: 0,
        eyeHeight: STAND_EYE_HEIGHT,
      });
    }
    this.botCandidates.length = needed;

    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      const c = this.botCandidates[i];
      c.id = b.id;
      c.team = b.team;
      c.alive = b.alive;
      c.spawnProtected = b.spawnProtectTimer > 0;
      c.x = b.physics.x;
      c.y = b.physics.y;
      c.z = b.physics.z;
      c.eyeHeight = b.physics.eyeHeight;
    }

    const pc = this.botCandidates[this.bots.length];
    pc.id = 'player';
    pc.team = this.playerTeam;
    pc.alive = this.playerAlive;
    pc.spawnProtected = this.playerSpawnProtect > 0;
    pc.x = this.playerPhysics.x;
    pc.y = this.playerPhysics.y;
    pc.z = this.playerPhysics.z;
    pc.eyeHeight = this.playerPhysics.eyeHeight;

    const candidates = this.botCandidates;

    this.radarSpotTimer -= dt;
    const runRadarSpot = this.radarSpotTimer <= 0;
    if (runRadarSpot) {
      this.radarSpotTimer = 0.12;
    }

    for (const bot of this.bots) {
      if (!bot.alive) {
        bot.respawnTimer -= dt;
        bot.update(dt, this.difficulty, candidates, this.map.hitMeshes, this.map.colliders, this.map.ramps);
        if (bot.respawnTimer <= 0) {
          const sp = this.pickSafestSpawn(bot.team);
          bot.spawnAt(sp.x, sp.y, sp.z, sp.yaw);
        }
        continue;
      }

      const fireEvent = bot.update(
        dt,
        this.difficulty,
        candidates,
        this.map.hitMeshes,
        this.map.colliders,
        this.map.ramps
      );

      if (fireEvent) {
        bot.spottedTimer = 2.5;
        // Spatialized bot gunshot audio
        const dx = bot.physics.x - this.playerPhysics.x;
        const dz = bot.physics.z - this.playerPhysics.z;
        const dist = Math.hypot(dx, dz);
        _rightVec.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
        const pan = dist > 0.5 ? (dx * _rightVec.x + dz * _rightVec.z) / dist : 0;
        this.sound.playGunshot(fireEvent.weapon, dist, pan);

        this.resolveHitscanShot(
          bot.id,
          bot.team,
          fireEvent.weapon,
          fireEvent.origin,
          fireEvent.dir,
          fireEvent.muzzlePos,
          false
        );
      }

      // Mark enemy bots within player's clear sightline for radar (~8Hz throttled)
      if (runRadarSpot && bot.team !== this.playerTeam && this.playerAlive) {
        const dist = Math.hypot(bot.physics.x - this.playerPhysics.x, bot.physics.z - this.playerPhysics.z);
        if (dist < 42) {
          _rayOrigin.set(this.playerPhysics.x, this.playerPhysics.y + this.playerPhysics.eyeHeight, this.playerPhysics.z);
          _muzzlePos.set(bot.physics.x, bot.physics.y + 1.45, bot.physics.z);
          _rayDir.subVectors(_muzzlePos, _rayOrigin).normalize();
          _fwdVec.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
          if (_rayDir.dot(_fwdVec) > 0.38) {
            this.raycaster.set(_rayOrigin, _rayDir);
            this.raycaster.near = 0.1;
            this.raycaster.far = dist - 0.3;
            const blocked = this.raycaster.intersectObjects(this.map.hitMeshes, false);
            if (blocked.length === 0) {
              bot.spottedTimer = Math.max(bot.spottedTimer, 1.0);
            }
          }
        }
      }
    }
  }

  public getMapRadarRects() {
    return this.map.radarRects;
  }

  private buildScoreboard(): CombatantScoreRow[] {
    const rows: CombatantScoreRow[] = [
      {
        id: 'player',
        name: '我（玩家）',
        team: this.playerTeam,
        isPlayer: true,
        kills: this.playerKills,
        deaths: this.playerDeaths,
        headshots: this.playerHeadshots,
        score: this.playerScore,
        alive: this.playerAlive,
        weapon: this.activeWeapon,
      },
      ...this.bots.map((b) => ({
        id: b.id,
        name: b.name,
        team: b.team,
        isPlayer: false,
        kills: b.kills,
        deaths: b.deaths,
        headshots: b.headshots,
        score: b.score,
        alive: b.alive,
        weapon: b.weapon,
      })),
    ];
    rows.sort((a, b) => b.kills - a.kills || b.score - a.score || a.deaths - b.deaths);
    return rows;
  }

  private emitHudSnapshot(): void {
    const scoreboard = this.buildScoreboard();
    const spec = WEAPON_SPECS[this.activeWeapon];
    const spreadRad = this.getCurrentSpreadRadians();
    const spreadRadiusPx = Math.min(54, Math.max(3, spreadRad * 620));

    const radarEntities: RadarEntity[] = [
      {
        id: 'player',
        x: this.playerPhysics.x,
        z: this.playerPhysics.z,
        yaw: this.playerYaw,
        team: this.playerTeam,
        isPlayer: true,
        spotted: true,
      },
      ...this.bots
        .filter((b) => b.alive && (b.team === this.playerTeam || b.spottedTimer > 0))
        .map((b) => ({
          id: b.id,
          x: b.physics.x,
          z: b.physics.z,
          yaw: b.yaw,
          team: b.team,
          isPlayer: false,
          spotted: b.spottedTimer > 0,
        })),
    ];

    this.onHudUpdate({
      phase: this.phase,
      playerTeam: this.playerTeam,
      difficulty: this.difficulty,
      ctScore: this.ctScore,
      tScore: this.tScore,
      targetScore: TARGET_KILLS,
      matchElapsed: this.matchElapsed,
      pointerLocked: this.pointerLocked,

      alive: this.playerAlive,
      respawnRemaining: Math.max(0, this.playerRespawnTimer),
      spawnProtected: this.playerSpawnProtect > 0,
      hp: this.playerHp,
      armor: this.playerArmor,
      hasHelmet: this.playerHasHelmet,

      activeWeapon: this.activeWeapon,
      primaryWeapon: this.primaryWeapon,
      secondaryWeapon: this.secondaryWeapon,
      ammoInMag: this.ammoMag[this.activeWeapon],
      magSize: spec.magSize,
      reserveAmmo: this.ammoReserve[this.activeWeapon],
      isReloading: this.isReloading,
      reloadProgress: this.isReloading ? 1 - this.reloadTimer / this.reloadDuration : 0,
      scopeStage: this.scopeStage,
      spreadRadiusPx,
      moveSpeed: Math.hypot(this.playerPhysics.vx, this.playerPhysics.vz),

      hitmarker: {
        active: this.hitmarkerActive,
        isHeadshot: this.hitmarkerHeadshot,
        isKill: this.hitmarkerKill,
        alpha: this.hitmarkerAlpha,
      },
      damageIndicators: this.damageIndicators.map((d) => ({ ...d })),
      damageFlashAlpha: this.damageFlashAlpha,
      killBannerText: this.killBannerText,

      killFeed: [...this.killFeed],
      scoreboard,
      radarEntities,
      playerPos: { x: this.playerPhysics.x, z: this.playerPhysics.z, yaw: this.playerYaw },

      winnerTeam: this.winnerTeam,
      mvpRow: scoreboard[0] ?? null,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.setCharacterPreview(null);
    this.clearBots();
    this.effects.dispose();
    this.viewModel.dispose();
    this.map.dispose();
    this.sound.dispose();
    this.playerHitboxes.forEach((m) => m.geometry.dispose());
    if (this.playerHitboxes[0]) (this.playerHitboxes[0].material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
