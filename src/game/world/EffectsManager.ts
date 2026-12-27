import * as THREE from 'three';

interface TracerItem {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  baseWidth: number;
  length: number;
}

interface CasingItem {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
}

interface ImpactSpark {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface BulletDecal {
  mesh: THREE.Mesh;
  life: number;
}

const _up = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _quat = new THREE.Quaternion();

export class EffectsManager {
  private scene: THREE.Scene;
  private tracers: TracerItem[] = [];
  private casings: CasingItem[] = [];
  private sparks: ImpactSpark[] = [];
  private decals: BulletDecal[] = [];

  private tracerGeo: THREE.CylinderGeometry;
  private tracerMat: THREE.MeshBasicMaterial;
  private sniperTracerMat: THREE.MeshBasicMaterial;
  private casingGeo: THREE.CylinderGeometry;
  private casingMat: THREE.MeshLambertMaterial;
  private sparkGeo: THREE.BoxGeometry;
  private sparkMat: THREE.MeshBasicMaterial;
  private bloodMat: THREE.MeshBasicMaterial;
  private decalGeo: THREE.CircleGeometry;
  private decalMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.tracerGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 5);
    this.tracerMat = new THREE.MeshBasicMaterial({
      color: 0xffe484,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.sniperTracerMat = new THREE.MeshBasicMaterial({
      color: 0xfff5c0,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });

    this.casingGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.036, 6);
    this.casingMat = new THREE.MeshLambertMaterial({
      color: 0xd4a64a,
    });

    this.sparkGeo = new THREE.BoxGeometry(0.045, 0.045, 0.045);
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc864 });
    this.bloodMat = new THREE.MeshBasicMaterial({ color: 0xb91c1c });

    this.decalGeo = new THREE.CircleGeometry(0.042, 8);
    this.decalMat = new THREE.MeshBasicMaterial({
      color: 0x1c1917,
      transparent: true,
      opacity: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      depthWrite: false,
    });
  }

  public spawnTracer(start: THREE.Vector3, end: THREE.Vector3, isSniper = false): void {
    const dist = start.distanceTo(end);
    if (dist < 0.25) return;

    const mat = isSniper ? this.sniperTracerMat : this.tracerMat;
    const mesh = new THREE.Mesh(this.tracerGeo, mat);

    _mid.addVectors(start, end).multiplyScalar(0.5);
    _dir.subVectors(end, start).normalize();
    _quat.setFromUnitVectors(_up, _dir);

    const baseWidth = isSniper ? 1.8 : 1.0;
    const maxLife = isSniper ? 0.22 : 0.09;
    mesh.position.copy(_mid);
    mesh.quaternion.copy(_quat);
    mesh.scale.set(baseWidth, dist, baseWidth);

    this.scene.add(mesh);
    this.tracers.push({ mesh, life: maxLife, maxLife, baseWidth, length: dist });
  }

  public spawnShellCasing(origin: THREE.Vector3, rightDir: THREE.Vector3, upDir: THREE.Vector3): void {
    if (this.casings.length > 28) {
      const oldest = this.casings.shift()!;
      this.scene.remove(oldest.mesh);
    }
    const mesh = new THREE.Mesh(this.casingGeo, this.casingMat);
    mesh.position.copy(origin);
    this.scene.add(mesh);

    const speed = 1.8 + Math.random() * 1.1;
    this.casings.push({
      mesh,
      vx: rightDir.x * speed + (Math.random() - 0.5) * 0.4,
      vy: upDir.y * (1.7 + Math.random() * 0.7),
      vz: rightDir.z * speed + (Math.random() - 0.5) * 0.4,
      rx: (Math.random() - 0.5) * 18,
      ry: (Math.random() - 0.5) * 18,
      life: 1.0,
    });
  }

  public spawnImpact(point: THREE.Vector3, normal: THREE.Vector3, isFlesh: boolean): void {
    const count = isFlesh ? 5 : 4;
    const mat = isFlesh ? this.bloodMat : this.sparkMat;
    for (let i = 0; i < count; i++) {
      if (this.sparks.length > 48) {
        const old = this.sparks.shift()!;
        this.scene.remove(old.mesh);
      }
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(point);
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        vx: normal.x * 2.2 + (Math.random() - 0.5) * 3.0,
        vy: normal.y * 2.2 + Math.random() * 2.4,
        vz: normal.z * 2.2 + (Math.random() - 0.5) * 3.0,
        life: 0.25 + Math.random() * 0.15,
      });
    }

    if (!isFlesh) {
      if (this.decals.length > 42) {
        const old = this.decals.shift()!;
        this.scene.remove(old.mesh);
      }
      const decal = new THREE.Mesh(this.decalGeo, this.decalMat);
      decal.position.copy(point).addScaledVector(normal, 0.015);
      _quat.setFromUnitVectors(_zAxis, normal);
      decal.quaternion.copy(_quat);
      this.scene.add(decal);
      this.decals.push({ mesh: decal, life: 12.0 });
    }
  }

  public update(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        this.tracers.splice(i, 1);
      } else {
        const w = t.baseWidth * (t.life / t.maxLife);
        t.mesh.scale.set(w, t.length, w);
      }
    }

    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        this.casings.splice(i, 1);
        continue;
      }
      c.vy -= 14 * dt;
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y += c.vy * dt;
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.x += c.rx * dt;
      c.mesh.rotation.y += c.ry * dt;
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
        continue;
      }
      s.vy -= 11 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
    }

    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        this.decals.splice(i, 1);
      }
    }
  }

  public clearAll(): void {
    for (const t of this.tracers) {
      this.scene.remove(t.mesh);
    }
    this.tracers = [];
    for (const c of this.casings) this.scene.remove(c.mesh);
    this.casings = [];
    for (const s of this.sparks) this.scene.remove(s.mesh);
    this.sparks = [];
    for (const d of this.decals) this.scene.remove(d.mesh);
    this.decals = [];
  }

  public dispose(): void {
    this.clearAll();
    this.tracerGeo.dispose();
    this.tracerMat.dispose();
    this.sniperTracerMat.dispose();
    this.casingGeo.dispose();
    this.casingMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.bloodMat.dispose();
    this.decalGeo.dispose();
    this.decalMat.dispose();
  }
}
