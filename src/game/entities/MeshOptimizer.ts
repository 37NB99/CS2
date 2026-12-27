import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

function countTriangles(geo: THREE.BufferGeometry): number {
  if (geo.index) return Math.floor(geo.index.count / 3);
  const pos = geo.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

const PRESERVED_ATTRIBUTES = [
  'position',
  'normal',
  'uv',
  'color',
  'skinIndex',
  'skinWeight',
] as const;

type AnyAttr = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;

function extractDensePositions(posAttr: AnyAttr): Float32Array {
  if (
    !(posAttr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute &&
    posAttr.array instanceof Float32Array &&
    posAttr.itemSize === 3
  ) {
    return posAttr.array;
  }
  const count = posAttr.count;
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    out[i * 3] = posAttr.getX(i);
    out[i * 3 + 1] = posAttr.getY(i);
    out[i * 3 + 2] = posAttr.getZ(i);
  }
  return out;
}

function copyCompactAttribute(
  attr: AnyAttr,
  newToOld: Int32Array,
  newVertCount: number
): THREE.BufferAttribute {
  const itemSize = attr.itemSize;
  const isSkinIndex = attr.name === 'skinIndex';
  const outArray = isSkinIndex
    ? new Uint16Array(newVertCount * itemSize)
    : new Float32Array(newVertCount * itemSize);

  for (let nv = 0; nv < newVertCount; nv++) {
    const ov = newToOld[nv];
    const base = nv * itemSize;
    if (itemSize >= 1) outArray[base] = attr.getX(ov);
    if (itemSize >= 2) outArray[base + 1] = attr.getY(ov);
    if (itemSize >= 3) outArray[base + 2] = attr.getZ(ov);
    if (itemSize >= 4) outArray[base + 3] = attr.getW(ov);
  }

  return new THREE.BufferAttribute(outArray, itemSize, isSkinIndex ? false : attr.normalized);
}

/**
 * WASM MeshoptSimplifier mesh decimator.
 * Preserves skinIndex/skinWeight/UVs/normals and compacts unused vertices out of VRAM.
 */
export async function decimateGeometryAsync(
  geometry: THREE.BufferGeometry,
  targetMaxTris: number
): Promise<THREE.BufferGeometry> {
  const srcTris = countTriangles(geometry);
  if (srcTris <= targetMaxTris || srcTris === 0) {
    return geometry;
  }
  // Multi-material group ranges rely on exact index offsets; skip decimation to preserve submeshes
  if (geometry.groups && geometry.groups.length > 1) {
    return geometry;
  }

  const posAttr = geometry.getAttribute('position') as AnyAttr | undefined;
  if (!posAttr) return geometry;

  await MeshoptSimplifier.ready;
  if (!MeshoptSimplifier.supported) return geometry;

  let workingGeo = geometry;
  if (!workingGeo.index) {
    try {
      const welded = mergeVertices(workingGeo, 1e-4);
      if (welded.index && welded.index.count >= 3) {
        workingGeo = welded;
      } else {
        welded.dispose();
        return geometry;
      }
    } catch {
      return geometry;
    }
  }

  const indexAttr = workingGeo.index!;
  const posForSimp = workingGeo.getAttribute('position') as AnyAttr;
  const densePos = extractDensePositions(posForSimp);
  const srcIndices = new Uint32Array(indexAttr.count);
  for (let i = 0; i < indexAttr.count; i++) {
    srcIndices[i] = indexAttr.getX(i);
  }

  const targetIndexCount = Math.max(12, Math.floor(targetMaxTris) * 3);
  if (targetIndexCount >= srcIndices.length) {
    if (workingGeo !== geometry) workingGeo.dispose();
    return geometry;
  }

  let [simplifiedIndices] = MeshoptSimplifier.simplify(
    srcIndices,
    densePos,
    3,
    targetIndexCount,
    0.05,
    ['LockBorder']
  );

  // If topology constraints prevented hitting target budget, run sloppy simplification
  if (simplifiedIndices.length / 3 > targetMaxTris * 1.35) {
    const [sloppy] = MeshoptSimplifier.simplifySloppy(
      srcIndices,
      densePos,
      3,
      null,
      targetIndexCount,
      0.12
    );
    if (sloppy.length >= 3 && sloppy.length < simplifiedIndices.length) {
      simplifiedIndices = sloppy;
    }
  }

  if (simplifiedIndices.length < 3 || simplifiedIndices.length >= srcIndices.length) {
    if (workingGeo !== geometry) workingGeo.dispose();
    return geometry;
  }

  // Remap & compact vertices so unused high-poly vertices are removed from GPU buffers
  const vertCount = posForSimp.count;
  const oldToNew = new Int32Array(vertCount).fill(-1);
  const newToOld = new Int32Array(vertCount);
  let newVertCount = 0;
  const compactIndices = new Uint32Array(simplifiedIndices.length);

  for (let i = 0; i < simplifiedIndices.length; i++) {
    const oldV = simplifiedIndices[i];
    let newV = oldToNew[oldV];
    if (newV === -1) {
      newV = newVertCount++;
      oldToNew[oldV] = newV;
      newToOld[newV] = oldV;
    }
    compactIndices[i] = newV;
  }

  const result = new THREE.BufferGeometry();
  for (const attrName of PRESERVED_ATTRIBUTES) {
    const attr = workingGeo.getAttribute(attrName) as AnyAttr | undefined;
    if (attr) {
      result.setAttribute(attrName, copyCompactAttribute(attr, newToOld, newVertCount));
    }
  }

  if (newVertCount <= 65535) {
    result.setIndex(new THREE.BufferAttribute(new Uint16Array(compactIndices), 1));
  } else {
    result.setIndex(new THREE.BufferAttribute(compactIndices, 1));
  }

  if (!result.getAttribute('normal')) {
    result.computeVertexNormals();
  }
  result.computeBoundingBox();
  result.computeBoundingSphere();

  if (workingGeo !== geometry) {
    workingGeo.dispose();
  }
  geometry.dispose();
  return result;
}

const COLOR_TEXTURE_SLOTS = ['map', 'emissiveMap'] as const;
const PBR_AUX_TEXTURE_SLOTS = [
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'sheenColorMap',
  'specularMap',
  'envMap',
] as const;

export function downscaleMaterialTextures(
  material: THREE.Material,
  maxTextureSize: number,
  seenTextures: Set<THREE.Texture>
): void {
  const mat = material as unknown as Record<string, THREE.Texture | null | undefined>;
  for (const slot of COLOR_TEXTURE_SLOTS) {
    const tex = mat[slot];
    if (!tex || seenTextures.has(tex) || !tex.image) continue;
    seenTextures.add(tex);

    const img = tex.image as { width?: number; height?: number; close?: () => void };
    const w = img.width ?? 0;
    const h = img.height ?? 0;
    if ((w <= maxTextureSize && h <= maxTextureSize) || w === 0 || h === 0) continue;

    const scale = maxTextureSize / Math.max(w, h);
    const nw = Math.max(64, Math.round(w * scale));
    const nh = Math.max(64, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = nw;
    canvas.height = nh;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    try {
      ctx.drawImage(tex.image as CanvasImageSource, 0, 0, nw, nh);
      if (typeof img.close === 'function') {
        img.close();
      }
      tex.image = canvas;
      tex.needsUpdate = true;
    } catch {
      // Ignore if source image cannot be drawn to 2D canvas
    }
  }
}

function convertToLambertMaterial(
  mat: THREE.Material,
  materialCache: Map<THREE.Material, THREE.Material>
): THREE.Material {
  const existing = materialCache.get(mat);
  if (existing) return existing;

  if (mat instanceof THREE.MeshStandardMaterial) {
    // Release heavy PBR auxiliary textures not used by MeshLambertMaterial
    const raw = mat as unknown as Record<string, THREE.Texture | null | undefined>;
    for (const slot of PBR_AUX_TEXTURE_SLOTS) {
      const auxTex = raw[slot];
      if (auxTex) {
        auxTex.dispose();
        raw[slot] = null;
      }
    }

    const lambert = new THREE.MeshLambertMaterial({
      name: mat.name,
      color: mat.color.clone(),
      map: mat.map,
      emissive: mat.emissive.clone(),
      emissiveMap: mat.emissiveMap,
      emissiveIntensity: mat.emissiveIntensity,
      transparent: mat.transparent,
      opacity: mat.opacity,
      alphaTest: mat.alphaTest,
      depthTest: mat.depthTest,
      depthWrite: mat.depthWrite,
      side: mat.side,
      vertexColors: mat.vertexColors,
    });

    materialCache.set(mat, lambert);
    mat.dispose();
    return lambert;
  }

  materialCache.set(mat, mat);
  return mat;
}

export async function optimizeObject3DAsync(
  root: THREE.Object3D,
  options: {
    targetMaxTris: number;
    maxTextureSize: number;
    useLambertMaterial: boolean;
  }
): Promise<void> {
  const meshes: THREE.Mesh[] = [];
  root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      meshes.push(child as THREE.Mesh);
    }
  });

  const seenMaterials = new Set<THREE.Material>();
  const seenTextures = new Set<THREE.Texture>();
  const lambertCache = new Map<THREE.Material, THREE.Material>();

  for (const mesh of meshes) {
    mesh.castShadow = false;
    mesh.receiveShadow = false;

    mesh.geometry = await decimateGeometryAsync(mesh.geometry, options.targetMaxTris);
    if (options.useLambertMaterial && mesh.geometry.getAttribute('tangent')) {
      mesh.geometry.deleteAttribute('tangent');
    }

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) => {
        if (!m) return m;
        if (!seenMaterials.has(m)) {
          seenMaterials.add(m);
          downscaleMaterialTextures(m, options.maxTextureSize, seenTextures);
        }
        return options.useLambertMaterial ? convertToLambertMaterial(m, lambertCache) : m;
      });
    } else if (mesh.material) {
      if (!seenMaterials.has(mesh.material)) {
        seenMaterials.add(mesh.material);
        downscaleMaterialTextures(mesh.material, options.maxTextureSize, seenTextures);
      }
      if (options.useLambertMaterial) {
        mesh.material = convertToLambertMaterial(mesh.material, lambertCache);
      }
    }
  }
}
