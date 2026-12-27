import * as THREE from 'three';
import { CharacterModelConfig } from '../config/characterAssets';
import { MAP_WAYPOINTS, Waypoint } from '../config/mapWaypoints';
import { getTeamPrimaryWeapon, WEAPON_SPECS } from '../config/weapons';
import { CharacterPhysicsState, STAND_EYE_HEIGHT, stepCharacterPhysics } from '../engine/Physics';
import { BotDifficulty, Team, WeaponId } from '../types';
import { AABBCollider, RampCollider } from '../world/DesertMap';
import { BotCharacterModel } from './BotCharacterModel';

export interface BotTargetCandidate {
  id: string;
  team: Team;
  alive: boolean;
  spawnProtected: boolean;
  x: number;
  y: number;
  z: number;
  eyeHeight: number;
}

export interface BotFireEvent {
  shooterId: string;
  weapon: WeaponId;
  origin: THREE.Vector3;
  dir: THREE.Vector3;
  muzzlePos: THREE.Vector3;
}

const DIFFICULTY_TUNING: Record<
  BotDifficulty,
  { reactionTime: number; aimError: number; headshotBias: number; strafeFreq: number }
> = {
  easy: { reactionTime: 0.56, aimError: 0.085, headshotBias: 0.08, strafeFreq: 0.35 },
  normal: { reactionTime: 0.31, aimError: 0.044, headshotBias: 0.2, strafeFreq: 0.65 },
  hard: { reactionTime: 0.16, aimError: 0.02, headshotBias: 0.36, strafeFreq: 0.9 },
};

const _origin = new THREE.Vector3();
const _target = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _muzzle = new THREE.Vector3();
const _sharedRaycaster = new THREE.Raycaster();

export class BotController {
  public readonly id: string;
  public readonly name: string;
  public readonly team: Team;
  public readonly isSniperRole: boolean;
  public weapon: WeaponId;

  public physics: CharacterPhysicsState;
  public model: BotCharacterModel;

  // Combat & scoreboard stats
  public hp = 100;
  public armor = 100;
  public hasHelmet = true;
  public alive = true;
  public respawnTimer = 0;
  public spawnProtectTimer = 0;
  public spawnOriginX = 0;
  public spawnOriginZ = 0;
  public spottedTimer = 0;

  public kills = 0;
  public deaths = 0;
  public headshots = 0;
  public score = 0;

  public yaw = 0;
  private targetYaw = 0;
  private ammoInMag = 30;
  private fireCooldown = 0;
  private reloadTimer = 0;

  // AI Navigation & Combat
  private currentWp: Waypoint = MAP_WAYPOINTS[0];
  private nextWp: Waypoint = MAP_WAYPOINTS[0];
  private prevWpId = -1;
  private strafeSign = 1;
  private strafeTimer = 0;
  private reactionTimer = 0;
  private lockedEnemyId: string | null = null;
  private cachedEnemyId: string | null = null;
  private losCheckTimer = Math.random() * 0.1;
  private burstShots = 0;
  private burstPause = 0;

  private fireOrigin = new THREE.Vector3();
  private fireDir = new THREE.Vector3();
  private fireMuzzle = new THREE.Vector3();
  private fireEventObj: BotFireEvent;

  constructor(
    id: string,
    name: string,
    team: Team,
    isSniperRole: boolean,
    spawnX: number,
    spawnY: number,
    spawnZ: number,
    spawnYaw: number,
    characterConfig?: CharacterModelConfig
  ) {
    this.id = id;
    this.name = name;
    this.team = team;
    this.isSniperRole = isSniperRole;
    this.weapon = isSniperRole ? 'awm' : getTeamPrimaryWeapon(team);
    this.ammoInMag = WEAPON_SPECS[this.weapon].magSize;
    this.fireEventObj = {
      shooterId: id,
      weapon: this.weapon,
      origin: this.fireOrigin,
      dir: this.fireDir,
      muzzlePos: this.fireMuzzle,
    };

    this.physics = {
      x: spawnX,
      y: spawnY,
      z: spawnZ,
      vx: 0,
      vy: 0,
      vz: 0,
      grounded: true,
      crouching: false,
      eyeHeight: STAND_EYE_HEIGHT,
    };
    this.yaw = spawnYaw;
    this.targetYaw = spawnYaw;
    this.spawnOriginX = spawnX;
    this.spawnOriginZ = spawnZ;
    this.spawnProtectTimer = 1.5;

    this.model = new BotCharacterModel(id, team, this.weapon, characterConfig);
    this.pickNearestWaypoint();
    this.chooseNextWaypoint();
  }

  public spawnAt(x: number, y: number, z: number, yaw: number): void {
    this.physics.x = x;
    this.physics.y = y;
    this.physics.z = z;
    this.physics.vx = 0;
    this.physics.vy = 0;
    this.physics.vz = 0;
    this.physics.grounded = true;
    this.physics.crouching = false;
    this.physics.eyeHeight = STAND_EYE_HEIGHT;

    this.yaw = yaw;
    this.targetYaw = yaw;
    this.hp = 100;
    this.armor = 100;
    this.hasHelmet = true;
    this.alive = true;
    this.respawnTimer = 0;
    this.spawnProtectTimer = 1.5;
    this.spawnOriginX = x;
    this.spawnOriginZ = z;
    this.ammoInMag = WEAPON_SPECS[this.weapon].magSize;
    this.reloadTimer = 0;
    this.fireCooldown = 0.4;
    this.lockedEnemyId = null;
    this.cachedEnemyId = null;
    this.losCheckTimer = Math.random() * 0.08;
    this.reactionTimer = 0;
    this.model.setSpawnProtected(true);
    this.pickNearestWaypoint();
    this.chooseNextWaypoint();
  }

  private pickNearestWaypoint(): void {
    let best = MAP_WAYPOINTS[0];
    let bestD = Infinity;
    for (const wp of MAP_WAYPOINTS) {
      const d = (wp.x - this.physics.x) ** 2 + (wp.z - this.physics.z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = wp;
      }
    }
    this.currentWp = best;
    this.nextWp = best;
  }

  private chooseNextWaypoint(): void {
    const neighbors = this.currentWp.neighbors
      .map((id) => MAP_WAYPOINTS[id])
      .filter((wp) => wp.id !== this.prevWpId);
    const pool = neighbors.length > 0 ? neighbors : this.currentWp.neighbors.map((id) => MAP_WAYPOINTS[id]);
    if (pool.length === 0) return;

    // AWM bots bias toward mid sniper posts
    if (this.isSniperRole) {
      const sniperCandidate = pool.find((w) => w.isSniperPost || w.zone === 'MID');
      if (sniperCandidate && Math.random() < 0.72) {
        this.prevWpId = this.currentWp.id;
        this.nextWp = sniperCandidate;
        return;
      }
    }

    this.prevWpId = this.currentWp.id;
    this.nextWp = pool[Math.floor(Math.random() * pool.length)];
  }

  private hasLineOfSight(
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number,
    worldMeshes: THREE.Mesh[]
  ): boolean {
    _origin.set(fromX, fromY, fromZ);
    _target.set(toX, toY, toZ);
    const dist = _origin.distanceTo(_target);
    if (dist < 0.2) return true;
    _dir.subVectors(_target, _origin).normalize();

    _sharedRaycaster.set(_origin, _dir);
    _sharedRaycaster.near = 0.1;
    _sharedRaycaster.far = dist - 0.15;
    const hits = _sharedRaycaster.intersectObjects(worldMeshes, false);
    return hits.length === 0;
  }

  public update(
    dt: number,
    difficulty: BotDifficulty,
    candidates: BotTargetCandidate[],
    worldMeshes: THREE.Mesh[],
    colliders: AABBCollider[],
    ramps: RampCollider[]
  ): BotFireEvent | null {
    if (this.spottedTimer > 0) this.spottedTimer = Math.max(0, this.spottedTimer - dt);

    if (!this.alive) {
      this.model.setSpawnProtected(false);
      this.model.updateVisual(this.physics.x, this.physics.y, this.physics.z, this.yaw, 0, false, false, dt);
      return null;
    }

    // Spawn protection expiry (time or movement > 2.2m)
    if (this.spawnProtectTimer > 0) {
      this.spawnProtectTimer = Math.max(0, this.spawnProtectTimer - dt);
      const movedDist = Math.hypot(this.physics.x - this.spawnOriginX, this.physics.z - this.spawnOriginZ);
      if (movedDist > 2.2) {
        this.spawnProtectTimer = 0;
      }
    }
    this.model.setSpawnProtected(this.spawnProtectTimer > 0);

    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.burstPause > 0) this.burstPause = Math.max(0, this.burstPause - dt);
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloadTimer = 0;
        this.ammoInMag = WEAPON_SPECS[this.weapon].magSize;
      }
    }

    const tune = DIFFICULTY_TUNING[difficulty];
    const myEyeY = this.physics.y + this.physics.eyeHeight;

    // 1. Find closest visible enemy (staggered 10Hz LOS raycasts across bots)
    this.losCheckTimer -= dt;
    let visibleEnemy: BotTargetCandidate | null = null;
    if (this.losCheckTimer <= 0) {
      this.losCheckTimer = 0.1;
      let visibleDist = Infinity;
      for (const c of candidates) {
        if (!c.alive || c.team === this.team) continue;
        const distSq = (c.x - this.physics.x) ** 2 + (c.z - this.physics.z) ** 2;
        if (distSq > 58 * 58) continue;
        if (distSq < visibleDist) {
          const targetEyeY = c.y + c.eyeHeight - 0.12;
          if (this.hasLineOfSight(this.physics.x, myEyeY, this.physics.z, c.x, targetEyeY, c.z, worldMeshes)) {
            visibleDist = distSq;
            visibleEnemy = c;
          }
        }
      }
      this.cachedEnemyId = visibleEnemy ? visibleEnemy.id : null;
    } else if (this.cachedEnemyId) {
      for (const c of candidates) {
        if (c.id === this.cachedEnemyId && c.alive && c.team !== this.team) {
          const distSq = (c.x - this.physics.x) ** 2 + (c.z - this.physics.z) ** 2;
          if (distSq <= 58 * 58) {
            visibleEnemy = c;
          }
          break;
        }
      }
      if (!visibleEnemy) {
        this.cachedEnemyId = null;
      }
    }

    let wishX = 0;
    let wishZ = 0;
    let wantsCrouch = false;
    let fireEvent: BotFireEvent | null = null;
    const spec = WEAPON_SPECS[this.weapon];

    if (visibleEnemy) {
      const dx = visibleEnemy.x - this.physics.x;
      const dz = visibleEnemy.z - this.physics.z;
      const dist = Math.hypot(dx, dz);
      // Note: model faces -Z when yaw=0, so yaw = atan2(-dx, -dz)
      this.targetYaw = Math.atan2(-dx, -dz);

      if (this.lockedEnemyId !== visibleEnemy.id) {
        this.lockedEnemyId = visibleEnemy.id;
        this.reactionTimer = tune.reactionTime * (0.75 + Math.random() * 0.5);
        this.burstShots = 0;
      }

      this.reactionTimer = Math.max(0, this.reactionTimer - dt);

      // Combat strafe & counter-strafe behavior
      this.strafeTimer -= dt;
      if (this.strafeTimer <= 0) {
        this.strafeTimer = 0.45 + Math.random() * 0.55;
        this.strafeSign = Math.random() < 0.5 ? -1 : 1;
      }

      if (this.isSniperRole) {
        // AWM holds steady or crouches when taking shot
        wantsCrouch = this.fireCooldown <= 0.15;
        if (this.fireCooldown > 0.35) {
          // Strafe while cycling bolt
          const perpX = -dz / Math.max(dist, 0.1);
          const perpZ = dx / Math.max(dist, 0.1);
          wishX = perpX * this.strafeSign * 0.7;
          wishZ = perpZ * this.strafeSign * 0.7;
        }
      } else {
        // Rifle bots alternate between brief strafe and steady burst
        if (Math.random() < tune.strafeFreq && this.burstPause > 0) {
          const perpX = -dz / Math.max(dist, 0.1);
          const perpZ = dx / Math.max(dist, 0.1);
          wishX = perpX * this.strafeSign;
          wishZ = perpZ * this.strafeSign;
        } else if (dist > 26) {
          wishX = dx / dist;
          wishZ = dz / dist;
        }
      }

      // Fire decision
      if (
        this.reactionTimer <= 0 &&
        this.fireCooldown <= 0 &&
        this.reloadTimer <= 0 &&
        this.burstPause <= 0 &&
        !visibleEnemy.spawnProtected
      ) {
        if (this.ammoInMag <= 0) {
          this.reloadTimer = spec.reloadTime;
        } else {
          // Cancel spawn protection on firing
          this.spawnProtectTimer = 0;
          this.ammoInMag--;
          this.fireCooldown = this.weapon === 'awm' ? spec.fireInterval : spec.fireInterval * (1.1 + Math.random() * 0.35);
          this.burstShots++;
          if (this.weapon !== 'awm' && this.burstShots >= (difficulty === 'hard' ? 5 : 3)) {
            this.burstShots = 0;
            this.burstPause = difficulty === 'hard' ? 0.22 : 0.42;
          }

          // Aim at head or chest
          const aimHead = Math.random() < tune.headshotBias;
          const aimY = visibleEnemy.y + (aimHead ? visibleEnemy.eyeHeight : visibleEnemy.eyeHeight * 0.76);
          _origin.set(this.physics.x, myEyeY, this.physics.z);
          _target.set(visibleEnemy.x, aimY, visibleEnemy.z);
          _dir.subVectors(_target, _origin).normalize();

          // Apply difficulty-scaled angular inaccuracy + movement inaccuracy
          const speed = Math.hypot(this.physics.vx, this.physics.vz);
          const movePenalty = speed * 0.008;
          const err = tune.aimError + movePenalty;
          _dir.x += (Math.random() - 0.5) * err * 2;
          _dir.y += (Math.random() - 0.5) * err * 1.6;
          _dir.z += (Math.random() - 0.5) * err * 2;
          _dir.normalize();

          this.model.getMuzzleWorldPosition(_muzzle);
          this.fireOrigin.copy(_origin);
          this.fireDir.copy(_dir);
          this.fireMuzzle.copy(_muzzle);
          this.fireEventObj.weapon = this.weapon;
          fireEvent = this.fireEventObj;
        }
      }
    } else {
      this.lockedEnemyId = null;
      // Navigate along waypoint graph
      const dx = this.nextWp.x - this.physics.x;
      const dz = this.nextWp.z - this.physics.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 1.35) {
        this.currentWp = this.nextWp;
        if (this.isSniperRole && this.currentWp.isSniperPost && Math.random() < 0.75) {
          // Hold Mid angle briefly looking toward enemy side
          this.targetYaw = this.team === 'CT' ? Math.PI : 0;
        } else {
          this.chooseNextWaypoint();
        }
      } else {
        wishX = dx / dist;
        wishZ = dz / dist;
        this.targetYaw = Math.atan2(-wishX, -wishZ);
      }

      if (this.ammoInMag < Math.floor(spec.magSize * 0.35) && this.reloadTimer <= 0) {
        this.reloadTimer = spec.reloadTime;
      }
    }

    // Smooth yaw turn
    let yawDiff = this.targetYaw - this.yaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.yaw += yawDiff * Math.min(1, dt * 11);

    const maxSpeed = 5.4 * spec.moveSpeedFactor * (wantsCrouch ? 0.5 : 1);
    stepCharacterPhysics(this.physics, wishX, wishZ, maxSpeed, false, wantsCrouch, dt, colliders, ramps);

    const horizSpeed = Math.hypot(this.physics.vx, this.physics.vz);
    this.model.updateVisual(
      this.physics.x,
      this.physics.y,
      this.physics.z,
      this.yaw,
      horizSpeed,
      wantsCrouch,
      true,
      dt
    );

    return fireEvent;
  }

  public dispose(): void {
    this.model.dispose();
  }
}
