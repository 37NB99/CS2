import { Team } from '../types';

export interface Waypoint {
  id: number;
  x: number;
  y: number;
  z: number;
  neighbors: number[];
  zone: 'CT' | 'T' | 'MID' | 'A' | 'B';
  isSniperPost?: boolean;
}

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
  team: Team;
}

export const SPAWN_POINTS: SpawnPoint[] = [
  // CT Spawns (North, -Z looking South +Z => yaw = PI)
  { x: -12, y: 0, z: -40, yaw: Math.PI, team: 'CT' },
  { x: -5, y: 0, z: -41, yaw: Math.PI, team: 'CT' },
  { x: 0, y: 0, z: -40, yaw: Math.PI, team: 'CT' },
  { x: 6, y: 0, z: -41, yaw: Math.PI, team: 'CT' },
  { x: 14, y: 0, z: -39, yaw: Math.PI, team: 'CT' },
  { x: -24, y: 0, z: -38, yaw: Math.PI * 0.9, team: 'CT' },
  { x: 24, y: 0, z: -38, yaw: -Math.PI * 0.9, team: 'CT' },

  // T Spawns (South, +Z looking North -Z => yaw = 0)
  { x: -14, y: 0, z: 40, yaw: 0, team: 'T' },
  { x: -6, y: 0, z: 41, yaw: 0, team: 'T' },
  { x: 0, y: 0, z: 40, yaw: 0, team: 'T' },
  { x: 6, y: 0, z: 41, yaw: 0, team: 'T' },
  { x: 14, y: 0, z: 39, yaw: 0, team: 'T' },
  { x: -24, y: 0, z: 38, yaw: 0.15, team: 'T' },
  { x: 24, y: 0, z: 38, yaw: -0.15, team: 'T' },
];

// Connected tactical waypoint graph spanning CT, T, Mid, A-lane, B-lane, and connectors
export const MAP_WAYPOINTS: Waypoint[] = [
  // 0..3: CT Base & Approaches
  { id: 0, x: 0, y: 0, z: -37, neighbors: [1, 2, 4, 5], zone: 'CT' },
  { id: 1, x: -15, y: 0, z: -36, neighbors: [0, 14, 15], zone: 'CT' },
  { id: 2, x: 15, y: 0, z: -36, neighbors: [0, 8, 9], zone: 'CT' },
  { id: 3, x: 0, y: 1.5, z: -28, neighbors: [4, 5], zone: 'CT', isSniperPost: true },

  // 4..7: Mid Lane (Sniper & Catwalk)
  { id: 4, x: -4.5, y: 0, z: -22, neighbors: [0, 3, 6, 15], zone: 'MID', isSniperPost: true },
  { id: 5, x: 4.5, y: 0, z: -22, neighbors: [0, 3, 6, 9], zone: 'MID', isSniperPost: true },
  { id: 6, x: 0, y: 0, z: 0, neighbors: [4, 5, 7, 11, 17, 20, 21], zone: 'MID' },
  { id: 7, x: 0, y: 0, z: 22, neighbors: [6, 19, 22, 23], zone: 'MID', isSniperPost: true },

  // 8..13: A-Side (East +X)
  { id: 8, x: 26, y: 0, z: -30, neighbors: [2, 9, 10], zone: 'A' },
  { id: 9, x: 17, y: 0, z: -22, neighbors: [2, 5, 8, 10, 11], zone: 'A' },
  { id: 10, x: 26, y: 1.2, z: -6, neighbors: [8, 9, 11, 12], zone: 'A' },
  { id: 11, x: 16, y: 0, z: 0, neighbors: [6, 9, 10, 12, 13], zone: 'A' },
  { id: 12, x: 26, y: 0, z: 16, neighbors: [10, 11, 13, 21], zone: 'A' },
  { id: 13, x: 17, y: 0, z: 26, neighbors: [11, 12, 22, 23], zone: 'A' },

  // 14..19: B-Side (West -X)
  { id: 14, x: -26, y: 0, z: -30, neighbors: [1, 15, 16], zone: 'B' },
  { id: 15, x: -17, y: 0, z: -22, neighbors: [1, 4, 14, 16, 17], zone: 'B' },
  { id: 16, x: -26, y: 1.0, z: -2, neighbors: [14, 15, 17, 18], zone: 'B' },
  { id: 17, x: -16, y: 0, z: 0, neighbors: [6, 15, 16, 18, 19], zone: 'B' },
  { id: 18, x: -26, y: 0, z: 18, neighbors: [16, 17, 19, 20], zone: 'B' },
  { id: 19, x: -17, y: 0, z: 26, neighbors: [7, 17, 18, 22], zone: 'B' },

  // 20..23: Mid Connectors & T Base Approaches
  { id: 20, x: -9, y: 0, z: 10, neighbors: [6, 17, 18, 22], zone: 'MID' },
  { id: 21, x: 9, y: 0, z: 10, neighbors: [6, 11, 12, 23], zone: 'MID' },
  { id: 22, x: -6, y: 0, z: 34, neighbors: [7, 13, 19, 20, 23], zone: 'T', isSniperPost: true },
  { id: 23, x: 6, y: 0, z: 34, neighbors: [7, 13, 21, 22], zone: 'T', isSniperPost: true },
];
