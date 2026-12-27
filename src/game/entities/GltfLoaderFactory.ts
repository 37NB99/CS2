import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

let _sharedDracoLoader: DRACOLoader | null = null;

function getSharedDracoLoader(): DRACOLoader {
  if (!_sharedDracoLoader) {
    _sharedDracoLoader = new DRACOLoader();
  }
  return _sharedDracoLoader;
}

export async function createConfiguredGltfLoader(): Promise<GLTFLoader> {
  await MeshoptDecoder.ready;
  const loader = new GLTFLoader();
  loader.setDRACOLoader(getSharedDracoLoader());
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

export type GlbLoadResult =
  | { status: 'ok'; gltf: GLTF }
  | { status: 'missing' }
  | { status: 'error'; message: string };

function inspectBufferKind(buffer: ArrayBuffer): 'glb' | 'json' | 'html' | 'invalid' {
  if (buffer.byteLength < 12) return 'invalid';
  const bytes = new Uint8Array(buffer, 0, Math.min(32, buffer.byteLength));

  // GLB binary magic: 0x46546C67 ('glTF' little-endian -> 'g','l','T','F')
  if (bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x66) {
    return 'glb';
  }

  // Skip leading ASCII whitespace to check for JSON ('{') vs SPA HTML fallback ('<')
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d) continue;
    if (b === 0x3c) return 'html'; // '<' -> HTML fallback
    if (b === 0x7b) return 'json'; // '{' -> .gltf JSON
    break;
  }

  return 'invalid';
}

export async function loadGlbFromUrl(url: string): Promise<GlbLoadResult> {
  try {
    const response = await fetch(url, { cache: 'no-cache' });
    if (response.status === 404 || response.status === 204) {
      return { status: 'missing' };
    }
    if (!response.ok) {
      return { status: 'error', message: `HTTP ${response.status}` };
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) {
      return { status: 'missing' };
    }

    const buffer = await response.arrayBuffer();
    const kind = inspectBufferKind(buffer);
    if (kind === 'html') {
      return { status: 'missing' };
    }
    if (kind === 'invalid') {
      return { status: 'error', message: '无效的 GLB/glTF 文件头' };
    }

    const slashIdx = url.lastIndexOf('/');
    const basePath = slashIdx >= 0 ? url.slice(0, slashIdx + 1) : '';
    const loader = await createConfiguredGltfLoader();
    const payload = kind === 'json' ? new TextDecoder().decode(buffer) : buffer;
    const gltf = await loader.parseAsync(payload, basePath);
    return { status: 'ok', gltf };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : '未知加载错误',
    };
  }
}

export async function loadGlbFromFile(file: File): Promise<GLTF> {
  const buffer = await file.arrayBuffer();
  const kind = inspectBufferKind(buffer);
  if (kind === 'html' || kind === 'invalid') {
    throw new Error('文件不是有效的 .glb 或 .gltf 模型');
  }
  const loader = await createConfiguredGltfLoader();
  const payload = kind === 'json' ? new TextDecoder().decode(buffer) : buffer;
  return loader.parseAsync(payload, '');
}
