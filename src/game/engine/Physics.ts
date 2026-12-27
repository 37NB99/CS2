import { AABBCollider, MAP_BOUNDS, RampCollider } from '../world/DesertMap';

export interface CharacterPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  crouching: boolean;
  eyeHeight: number;
}

export const PLAYER_RADIUS = 0.36;
export const STAND_HEIGHT = 1.78;
export const CROUCH_HEIGHT = 1.22;
export const STAND_EYE_HEIGHT = 1.62;
export const CROUCH_EYE_HEIGHT = 1.08;

export const GRAVITY = 22.0;
export const JUMP_VELOCITY = 7.4;
export const BASE_RUN_SPEED = 6.5;

export function getGroundHeightAt(
  x: number,
  z: number,
  currentY: number,
  colliders: AABBCollider[],
  ramps: RampCollider[],
  radius = PLAYER_RADIUS
): number {
  let maxGround = 0;

  // Check ramps first
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    if (x + radius > r.minX && x - radius < r.maxX && z + radius > r.minZ && z - radius < r.maxZ) {
      let t = 0;
      if (r.axis === 'z') {
        t = (z - r.minZ) / (r.maxZ - r.minZ);
      } else {
        t = (x - r.minX) / (r.maxX - r.minX);
      }
      t = Math.max(0, Math.min(1, t));
      const ry = r.yAtMin + (r.yAtMax - r.yAtMin) * t;
      if (ry <= currentY + 0.55 && ry > maxGround) {
        maxGround = ry;
      }
    }
  }

  // Check standable tops of boxes/platforms
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
      if (c.maxY <= currentY + 0.42 && c.maxY > maxGround) {
        maxGround = c.maxY;
      }
    }
  }

  return maxGround;
}

function overlapsSolid(
  x: number,
  y: number,
  z: number,
  height: number,
  radius: number,
  colliders: AABBCollider[],
  ramps: RampCollider[]
): boolean {
  const stepTol = 0.36; // Smoothly step onto low ramps/platforms
  const footY = y + stepTol;
  const headY = y + height;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      x + radius > c.minX &&
      x - radius < c.maxX &&
      z + radius > c.minZ &&
      z - radius < c.maxZ &&
      headY > c.minY &&
      footY < c.maxY
    ) {
      return true;
    }
  }

  // Prevent walking sideways into the tall end of a ramp when at ground level
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    if (x + radius > r.minX && x - radius < r.maxX && z + radius > r.minZ && z - radius < r.maxZ) {
      const t = r.axis === 'z'
        ? Math.max(0, Math.min(1, (z - r.minZ) / (r.maxZ - r.minZ)))
        : Math.max(0, Math.min(1, (x - r.minX) / (r.maxX - r.minX)));
      const ry = r.yAtMin + (r.yAtMax - r.yAtMin) * t;
      if (ry > y + 0.55) {
        return true;
      }
    }
  }

  return false;
}

export function stepCharacterPhysics(
  state: CharacterPhysicsState,
  wishDirX: number,
  wishDirZ: number,
  maxSpeed: number,
  wantsJump: boolean,
  wantsCrouch: boolean,
  dt: number,
  colliders: AABBCollider[],
  ramps: RampCollider[]
): void {
  // Crouch height smoothing
  state.crouching = wantsCrouch;
  const targetEye = wantsCrouch ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT;
  state.eyeHeight += (targetEye - state.eyeHeight) * Math.min(1, dt * 16);
  const currentHeight = wantsCrouch ? CROUCH_HEIGHT : STAND_HEIGHT;

  // Horizontal movement with CS2 counter-strafing friction
  const wishLen = Math.hypot(wishDirX, wishDirZ);
  const nx = wishLen > 0.001 ? wishDirX / wishLen : 0;
  const nz = wishLen > 0.001 ? wishDirZ / wishLen : 0;

  if (state.grounded) {
    // High friction stop
    const speed = Math.hypot(state.vx, state.vz);
    if (speed > 0.001) {
      // Extra braking if player presses opposite direction (counter-strafe!)
      const dot = (state.vx * nx + state.vz * nz) / speed;
      const friction = dot < -0.25 ? 19.5 : 11.5;
      const drop = speed * friction * dt;
      const newSpeed = Math.max(0, speed - drop);
      const ratio = newSpeed / speed;
      state.vx *= ratio;
      state.vz *= ratio;
    }

    if (wishLen > 0.001) {
      const accel = 44.0;
      state.vx += nx * accel * dt;
      state.vz += nz * accel * dt;
      const horiz = Math.hypot(state.vx, state.vz);
      if (horiz > maxSpeed) {
        state.vx = (state.vx / horiz) * maxSpeed;
        state.vz = (state.vz / horiz) * maxSpeed;
      }
    }

    if (wantsJump) {
      state.vy = JUMP_VELOCITY;
      state.grounded = false;
    }
  } else {
    // Air strafe control (limited)
    if (wishLen > 0.001) {
      const airAccel = 10.5;
      const proj = state.vx * nx + state.vz * nz;
      const addSpeed = Math.max(0, Math.min(maxSpeed * 0.65 - proj, airAccel * dt));
      state.vx += nx * addSpeed;
      state.vz += nz * addSpeed;
    }
  }

  // Gravity
  state.vy -= GRAVITY * dt;

  // Separate X and Z resolution for crisp wall sliding
  const nextX = Math.max(MAP_BOUNDS.minX + PLAYER_RADIUS, Math.min(MAP_BOUNDS.maxX - PLAYER_RADIUS, state.x + state.vx * dt));
  if (!overlapsSolid(nextX, state.y, state.z, currentHeight, PLAYER_RADIUS, colliders, ramps)) {
    state.x = nextX;
  } else {
    state.vx = 0;
  }

  const nextZ = Math.max(MAP_BOUNDS.minZ + PLAYER_RADIUS, Math.min(MAP_BOUNDS.maxZ - PLAYER_RADIUS, state.z + state.vz * dt));
  if (!overlapsSolid(state.x, state.y, nextZ, currentHeight, PLAYER_RADIUS, colliders, ramps)) {
    state.z = nextZ;
  } else {
    state.vz = 0;
  }

  // Vertical movement & ceiling/ground snap
  const nextY = state.y + state.vy * dt;
  const groundY = getGroundHeightAt(state.x, state.z, state.y, colliders, ramps, PLAYER_RADIUS);

  if (state.vy > 0) {
    // Check ceiling collision
    let hitCeiling = false;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (
        state.x + PLAYER_RADIUS > c.minX &&
        state.x - PLAYER_RADIUS < c.maxX &&
        state.z + PLAYER_RADIUS > c.minZ &&
        state.z - PLAYER_RADIUS < c.maxZ &&
        state.y + currentHeight <= c.minY + 0.05 &&
        nextY + currentHeight > c.minY
      ) {
        state.y = c.minY - currentHeight;
        state.vy = 0;
        hitCeiling = true;
        break;
      }
    }
    if (!hitCeiling) {
      state.y = nextY;
      state.grounded = false;
    }
  } else {
    if (nextY <= groundY + 0.01) {
      state.y = groundY;
      state.vy = 0;
      state.grounded = true;
    } else {
      state.y = nextY;
      state.grounded = false;
    }
  }
}
