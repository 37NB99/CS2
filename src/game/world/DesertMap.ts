import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createMapTextureSet, MapTextureSet } from './textures';

export interface AABBCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  tag: 'wall' | 'crate' | 'pillar' | 'platform' | 'lowwall';
}

export interface RampCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  axis: 'x' | 'z';
  yAtMin: number;
  yAtMax: number;
}

export interface RadarRect {
  x: number;
  z: number;
  w: number;
  d: number;
  kind: 'wall' | 'crate' | 'platform';
}

export const MAP_BOUNDS = {
  minX: -38,
  maxX: 38,
  minZ: -46,
  maxZ: 46,
};

interface GeometryBatch {
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
  includeInHitMeshes: boolean;
  geos: THREE.BufferGeometry[];
}

export class DesertMap {
  public readonly group = new THREE.Group();
  public readonly colliders: AABBCollider[] = [];
  public readonly ramps: RampCollider[] = [];
  public readonly hitMeshes: THREE.Mesh[] = [];
  public readonly radarRects: RadarRect[] = [];

  private textures: MapTextureSet;
  private materials: THREE.Material[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private pendingBatches = new Map<string, GeometryBatch>();

  // Shared materials across the entire map so static geometry batches cleanly
  private wallMat: THREE.MeshLambertMaterial;
  private plasterMat: THREE.MeshLambertMaterial;
  private darkMat: THREE.MeshLambertMaterial;
  private crateMat: THREE.MeshLambertMaterial;
  private trimMat: THREE.MeshLambertMaterial;
  private groundMat: THREE.MeshLambertMaterial;
  private plazaMat: THREE.MeshLambertMaterial;
  private hazardMat: THREE.MeshLambertMaterial;

  constructor(maxAnisotropy: number) {
    this.textures = createMapTextureSet(maxAnisotropy);

    this.wallMat = this.trackMat(
      new THREE.MeshLambertMaterial({
        map: this.textures.sandstoneWall,
      })
    );
    this.plasterMat = this.trackMat(
      new THREE.MeshLambertMaterial({
        map: this.textures.plasterWall,
      })
    );
    this.darkMat = this.trackMat(
      new THREE.MeshLambertMaterial({
        map: this.textures.darkSandstone,
      })
    );
    this.crateMat = this.trackMat(
      new THREE.MeshLambertMaterial({
        map: this.textures.woodCrate,
      })
    );
    this.trimMat = this.trackMat(
      new THREE.MeshLambertMaterial({
        color: 0x3b3a36,
      })
    );
    this.groundMat = this.trackMat(
      new THREE.MeshLambertMaterial({
        map: this.textures.sandFloor,
      })
    );
    this.plazaMat = this.trackMat(
      new THREE.MeshLambertMaterial({
        map: this.textures.concreteTile,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    this.hazardMat = this.trackMat(
      new THREE.MeshLambertMaterial({
        map: this.textures.hazardTrim,
      })
    );

    this.buildSkyAndGround();
    this.buildPerimeterAndBackdrop();
    this.buildMidLane();
    this.buildALane();
    this.buildBLane();
    this.buildSpawnBases();
    this.flushBatches();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private queueBatchGeometry(
    sourceGeo: THREE.BufferGeometry,
    mat: THREE.Material,
    castShadow: boolean,
    receiveShadow: boolean,
    includeInHitMeshes: boolean
  ): void {
    const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo;
    if (geo !== sourceGeo) {
      sourceGeo.dispose();
    }
    if (!geo.getAttribute('normal')) {
      geo.computeVertexNormals();
    }
    // Keep strictly consistent attributes across all geometries in a batch
    for (const attrName of Object.keys(geo.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
        geo.deleteAttribute(attrName);
      }
    }

    const key = `${mat.uuid}_${includeInHitMeshes ? 1 : 0}`;
    let batch = this.pendingBatches.get(key);
    if (!batch) {
      batch = {
        material: mat,
        castShadow: false,
        receiveShadow: false,
        includeInHitMeshes,
        geos: [],
      };
      this.pendingBatches.set(key, batch);
    }
    batch.geos.push(geo);
  }

  private flushBatches(): void {
    for (const batch of this.pendingBatches.values()) {
      if (batch.geos.length === 0) continue;
      const merged =
        batch.geos.length === 1 ? batch.geos[0] : mergeGeometries(batch.geos, false);
      if (batch.geos.length > 1) {
        for (const g of batch.geos) g.dispose();
      }
      if (!merged) continue;

      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      this.trackGeo(merged);

      const mesh = new THREE.Mesh(merged, batch.material);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.group.add(mesh);
      if (batch.includeInHitMeshes) {
        this.hitMeshes.push(mesh);
      }
    }
    this.pendingBatches.clear();
  }

  private addBox(
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    colliderTag: AABBCollider['tag'] | null,
    radarKind?: RadarRect['kind'],
    castShadow = true,
    includeInHitMeshes = true
  ): void {
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(cx, cy, cz);
    this.queueBatchGeometry(geo, mat, castShadow, true, includeInHitMeshes);

    if (colliderTag) {
      this.colliders.push({
        minX: cx - w * 0.5,
        maxX: cx + w * 0.5,
        minY: cy - h * 0.5,
        maxY: cy + h * 0.5,
        minZ: cz - d * 0.5,
        maxZ: cz + d * 0.5,
        tag: colliderTag,
      });
    }
    if (radarKind) {
      this.radarRects.push({ x: cx, z: cz, w, d, kind: radarKind });
    }
  }

  private addRamp(
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    axis: 'x' | 'z',
    yAtMin: number,
    yAtMax: number,
    mat: THREE.Material
  ): void {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    // Build custom wedge prism geometry so visual ramp & bullet raycast match collider 1:1
    const y00 = axis === 'z' ? yAtMin : yAtMin;
    const y10 = axis === 'z' ? yAtMin : yAtMax;
    const y01 = axis === 'z' ? yAtMax : yAtMin;
    const y11 = axis === 'z' ? yAtMax : yAtMax;

    const hw = w * 0.5;
    const hd = d * 0.5;

    const positions = new Float32Array([
      // Top sloped face (2 tris)
      -hw, y00, -hd,  -hw, y01,  hd,   hw, y11,  hd,
      -hw, y00, -hd,   hw, y11,  hd,   hw, y10, -hd,
      // Left side
      -hw, 0,   -hd,  -hw, 0,    hd,  -hw, y01,  hd,
      -hw, 0,   -hd,  -hw, y01,  hd,  -hw, y00, -hd,
      // Right side
       hw, 0,   -hd,   hw, y10, -hd,   hw, y11,  hd,
       hw, 0,   -hd,   hw, y11,  hd,   hw, 0,    hd,
      // Front/Back caps
      -hw, 0,    hd,   hw, 0,    hd,   hw, y11,  hd,
      -hw, 0,    hd,   hw, y11,  hd,  -hw, y01,  hd,
      -hw, 0,   -hd,  -hw, y00, -hd,   hw, y10, -hd,
      -hw, 0,   -hd,   hw, y10, -hd,   hw, 0,   -hd,
    ]);

    const uvs = new Float32Array(30 * 2);
    for (let i = 0; i < 30; i++) {
      uvs[i * 2] = (positions[i * 3] + hw) * 0.25;
      uvs[i * 2 + 1] = (positions[i * 3 + 2] + hd) * 0.25;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    geo.translate(cx, 0, cz);
    this.queueBatchGeometry(geo, mat, true, true, true);

    this.ramps.push({ minX, maxX, minZ, maxZ, axis, yAtMin, yAtMax });
    this.radarRects.push({ x: cx, z: cz, w, d, kind: 'platform' });
  }

  private addCrateCluster(x: number, y: number, z: number, doubleStack = false): void {
    // Base crate (1.35m cube — jumpable from crouch-jump or regular jump!)
    this.addBox(x, y + 0.675, z, 1.35, 1.35, 1.35, this.crateMat, 'crate', 'crate');
    // Corner metal straps (visual composite detail, non-colliding)
    this.addBox(x, y + 1.355, z, 1.38, 0.04, 0.14, this.trimMat, null, undefined, false, false);

    if (doubleStack) {
      this.addBox(x + 0.12, y + 1.95, z - 0.08, 1.2, 1.2, 1.2, this.crateMat, 'crate', 'crate');
    }
  }

  private addStonePillar(x: number, z: number, h = 4.6, w = 1.4): void {
    // Base plinth + shaft + capital (3-part composite pillar)
    this.addBox(x, 0.25, z, w + 0.28, 0.5, w + 0.28, this.darkMat, null, undefined, true);
    this.addBox(x, h * 0.5, z, w, h, w, this.wallMat, 'pillar', 'wall', true);
    this.addBox(x, h + 0.18, z, w + 0.32, 0.36, w + 0.32, this.darkMat, null, undefined, true);
  }

  private buildSkyAndGround(): void {
    // Sky dome (kept unmerged as single mesh, not part of hitMeshes)
    const skyGeo = this.trackGeo(new THREE.SphereGeometry(220, 32, 20));
    const skyMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.textures.skyDome,
        side: THREE.BackSide,
        fog: false,
      })
    );
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.group.add(skyMesh);

    // Extended desert floor outside perimeter so there is zero void edge
    const groundGeo = new THREE.PlaneGeometry(240, 240);
    groundGeo.rotateX(-Math.PI / 2);
    this.queueBatchGeometry(groundGeo, this.groundMat, false, true, true);

    // Concrete plaza pads at A, B, and Mid center (offset slightly +0.02 on Y to avoid z-fighting)
    for (const [px, pz, pw, pd] of [
      [0, 0, 14, 18],
      [25, -4, 16, 22],
      [-25, -2, 16, 22],
    ]) {
      const pGeo = new THREE.PlaneGeometry(pw, pd);
      pGeo.rotateX(-Math.PI / 2);
      pGeo.translate(px, 0.02, pz);
      this.queueBatchGeometry(pGeo, this.plazaMat, false, true, false);
    }

    // Hazard lines marking A & B sites
    this.addBox(26, 0.03, -6, 6.2, 0.04, 0.35, this.hazardMat, null, undefined, false, false);
    this.addBox(-26, 0.03, -2, 6.2, 0.04, 0.35, this.hazardMat, null, undefined, false, false);
  }

  private buildPerimeterAndBackdrop(): void {
    const h = 6.5;
    // Playable perimeter boundary walls
    this.addBox(0, h * 0.5, -46.5, 78, h, 1.5, this.wallMat, 'wall', 'wall');
    this.addBox(0, h * 0.5, 46.5, 78, h, 1.5, this.wallMat, 'wall', 'wall');
    this.addBox(-38.5, h * 0.5, 0, 1.5, h, 94, this.wallMat, 'wall', 'wall');
    this.addBox(38.5, h * 0.5, 0, 1.5, h, 94, this.wallMat, 'wall', 'wall');

    // Decorative outer desert skyline silhouettes (Mirage/Dust2 towers & rooftops)
    const towers: Array<[number, number, number, number, number]> = [
      [-48, -32, 10, 12, 12],
      [-52, 8, 12, 14, 16],
      [-48, 36, 10, 10, 12],
      [48, -34, 12, 13, 14],
      [50, 4, 11, 11, 18],
      [48, 34, 12, 15, 12],
      [-18, -56, 14, 12, 10],
      [18, -58, 16, 15, 10],
      [-16, 56, 14, 11, 10],
      [20, 56, 15, 14, 10],
    ];
    for (const [tx, tz, tw, th, td] of towers) {
      this.addBox(tx, th * 0.5, tz, tw, th, td, this.plasterMat, null, undefined, false, false);
      this.addBox(tx, th + 0.35, tz, tw + 0.4, 0.7, td + 0.4, this.darkMat, null, undefined, false, false);
    }
  }

  private buildMidLane(): void {
    // Mid lane dividers separating Mid from A-lane (x=+10) and B-lane (x=-10)
    // With 3 clean openings: North connector (z=-22), Center connector (z=0), South connector (z=+18)
    // West Mid divider (x = -10)
    this.addBox(-10, 2.3, -31, 1.8, 4.6, 14, this.wallMat, 'wall', 'wall');
    this.addBox(-10, 2.3, -11, 1.8, 4.6, 14, this.plasterMat, 'wall', 'wall');
    this.addBox(-10, 2.3, 10, 1.8, 4.6, 12, this.wallMat, 'wall', 'wall');
    this.addBox(-10, 2.3, 30, 1.8, 4.6, 12, this.plasterMat, 'wall', 'wall');

    // East Mid divider (x = +10)
    this.addBox(10, 2.3, -31, 1.8, 4.6, 14, this.wallMat, 'wall', 'wall');
    this.addBox(10, 2.3, -11, 1.8, 4.6, 14, this.plasterMat, 'wall', 'wall');
    this.addBox(10, 2.3, 10, 1.8, 4.6, 12, this.wallMat, 'wall', 'wall');
    this.addBox(10, 2.3, 30, 1.8, 4.6, 12, this.plasterMat, 'wall', 'wall');

    // Overhead sandstone arch lintels over connectors for clear architectural framing
    this.addBox(-10, 4.1, 0, 1.8, 1.0, 8.2, this.darkMat, null, undefined, true);
    this.addBox(10, 4.1, 0, 1.8, 1.0, 8.2, this.darkMat, null, undefined, true);

    // Dust2-style Mid Double-Door / Split Cover Walls (leaves crisp sniper slit down center)
    this.addBox(-4.6, 1.85, -14, 4.2, 3.7, 0.9, this.darkMat, 'wall', 'wall');
    this.addBox(4.6, 1.85, -14, 4.2, 3.7, 0.9, this.darkMat, 'wall', 'wall');

    // Mid center tactical cover: crates + headglitch low wall
    this.addBox(0, 0.52, 4.5, 3.2, 1.04, 0.85, this.darkMat, 'lowwall', 'wall');
    this.addCrateCluster(-3.8, 0, -2.5, true);
    this.addCrateCluster(3.8, 0, 6.5, false);

    // South Mid peek cover (T sniper side)
    this.addBox(-3.6, 0.55, 22, 2.8, 1.1, 0.8, this.darkMat, 'lowwall', 'wall');
    this.addBox(3.6, 0.55, 22, 2.8, 1.1, 0.8, this.darkMat, 'lowwall', 'wall');
    this.addCrateCluster(0, 0, 27, true);

    // CT Elevated Sniper Window / Catwalk (y = 1.5m) overlooking Mid
    this.addBox(0, 0.75, -28.5, 9.5, 1.5, 5.0, this.plasterMat, 'platform', 'platform');
    // Headglitch parapet on CT Sniper Window
    this.addBox(0, 1.95, -26.2, 5.6, 0.9, 0.6, this.darkMat, 'lowwall', 'wall');
    // Ramps up to CT Sniper Window from East & West
    this.addRamp(-8.2, -4.75, -31, -26, 'x', 0, 1.5, this.darkMat);
    this.addRamp(4.75, 8.2, -31, -26, 'x', 1.5, 0, this.darkMat);
  }

  private buildALane(): void {
    // A-Site elevated concrete/stone platform (x: 22..31, z: -10..-2, height 1.2m)
    this.addBox(26.5, 0.6, -6, 9.0, 1.2, 8.0, this.plasterMat, 'platform', 'platform');
    // Ramps onto A-Site from North & South
    this.addRamp(22, 31, -14.5, -10, 'z', 0, 1.2, this.darkMat);
    this.addRamp(22, 31, -2, 2.5, 'z', 1.2, 0, this.darkMat);

    // A-Site crates & headglitch cover
    this.addCrateCluster(27.5, 1.2, -6.5, true);
    this.addBox(23.5, 1.68, -3.5, 2.4, 0.96, 0.7, this.darkMat, 'lowwall', 'wall');

    // A-Long corner wall forcing tactical peeks
    this.addBox(28, 2.3, 10, 10, 4.6, 1.8, this.wallMat, 'wall', 'wall');
    this.addBox(19, 2.3, -15, 7.0, 4.6, 1.8, this.plasterMat, 'wall', 'wall');

    // Stone pillars & crates along A-Long
    this.addStonePillar(20, 8, 4.6, 1.5);
    this.addStonePillar(31, -22, 4.6, 1.5);
    this.addCrateCluster(22, 0, 22, true);
    this.addCrateCluster(31, 0, 26, false);
    this.addCrateCluster(20, 0, -28, true);
    this.addBox(29, 0.55, -24, 3.0, 1.1, 0.75, this.darkMat, 'lowwall', 'wall');
  }

  private buildBLane(): void {
    // B-Site compact stone terrace (x: -31..-22, z: -6..2, height 1.0m)
    this.addBox(-26.5, 0.5, -2, 9.0, 1.0, 8.0, this.plasterMat, 'platform', 'platform');
    this.addRamp(-31, -22, -10.5, -6, 'z', 0, 1.0, this.darkMat);
    this.addRamp(-31, -22, 2, 6.5, 'z', 1.0, 0, this.darkMat);

    // B-Site tight CQC cover walls & double boxes
    this.addCrateCluster(-27.2, 1.0, -2.5, true);
    this.addBox(-23.2, 1.48, 0.5, 2.2, 0.96, 0.7, this.darkMat, 'lowwall', 'wall');

    // B Tunnels / CQC L-walls
    this.addBox(-27, 2.3, 12, 9.5, 4.6, 1.8, this.wallMat, 'wall', 'wall');
    this.addBox(-22, 2.3, -17, 8.5, 4.6, 1.8, this.plasterMat, 'wall', 'wall');
    this.addBox(-32, 2.3, -24, 5.5, 4.6, 1.8, this.wallMat, 'wall', 'wall');

    // B pillars and crates
    this.addStonePillar(-19, 12, 4.6, 1.4);
    this.addStonePillar(-31, 4, 4.6, 1.4);
    this.addCrateCluster(-20, 0, 24, true);
    this.addCrateCluster(-30, 0, 25, false);
    this.addCrateCluster(-19, 0, -29, false);
    this.addBox(-25, 0.55, -28, 3.2, 1.1, 0.75, this.darkMat, 'lowwall', 'wall');
  }

  private buildSpawnBases(): void {
    // Cover boxes near CT and T bases to prevent spawn trapping
    this.addCrateCluster(-9, 0, -35, true);
    this.addCrateCluster(9, 0, -35, false);
    this.addBox(0, 0.55, -35, 3.4, 1.1, 0.8, this.darkMat, 'lowwall', 'wall');

    this.addCrateCluster(-10, 0, 35, false);
    this.addCrateCluster(10, 0, 35, true);
    this.addBox(0, 0.55, 35, 3.4, 1.1, 0.8, this.darkMat, 'lowwall', 'wall');
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.textures.dispose();
  }
}
