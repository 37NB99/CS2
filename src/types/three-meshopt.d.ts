declare module 'three/addons/libs/meshopt_simplifier.module.js' {
  export type MeshoptSimplifyFlag =
    | 'LockBorder'
    | 'Sparse'
    | 'ErrorAbsolute'
    | 'Prune'
    | 'Regularize'
    | 'Permissive'
    | 'RegularizeLight';

  export const MeshoptSimplifier: {
    ready: Promise<void>;
    supported: boolean;
    compactMesh(
      indices: Uint32Array | Int32Array | Uint16Array | Int16Array
    ): [Uint32Array, number];
    generatePositionRemap(
      vertex_positions: Float32Array,
      vertex_positions_stride: number
    ): Uint32Array;
    simplify(
      indices: Uint32Array | Int32Array | Uint16Array | Int16Array,
      vertex_positions: Float32Array,
      vertex_positions_stride: number,
      target_index_count: number,
      target_error: number,
      flags?: MeshoptSimplifyFlag[]
    ): [Uint32Array | Int32Array | Uint16Array | Int16Array, number];
    simplifySloppy(
      indices: Uint32Array | Int32Array | Uint16Array | Int16Array,
      vertex_positions: Float32Array,
      vertex_positions_stride: number,
      vertex_lock: Uint8Array | null | undefined,
      target_index_count: number,
      target_error: number
    ): [Uint32Array | Int32Array | Uint16Array | Int16Array, number];
  };
}
