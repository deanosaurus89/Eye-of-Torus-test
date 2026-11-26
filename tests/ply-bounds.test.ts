// PLY header counts must fit the remaining payload (resource-exhaustion hardening).
import { describe, expect, it } from 'vitest';
import { parsePLY } from '../src/core/io';

describe('PLY element-count bounds', () => {
  it('loads a tiny valid ascii PLY', () => {
    const full = new TextEncoder().encode(
      'ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\n' +
      'element face 1\nproperty list uchar int vertex_indices\nend_header\n' +
      '0 0 0\n1 0 0\n0 1 0\n3 0 1 2\n',
    );
    const m = parsePLY(full.buffer.slice(full.byteOffset, full.byteOffset + full.byteLength));
    expect(m.positions.length).toBe(9);
    expect(m.indices.length).toBe(3);
  });

  it('rejects a forged vertex count that exceeds the payload', () => {
    const full = new TextEncoder().encode(
      'ply\nformat ascii 1.0\nelement vertex 1000000000\nproperty float x\nproperty float y\nproperty float z\nend_header\n0 0 0\n',
    );
    expect(() => parsePLY(full.buffer.slice(full.byteOffset, full.byteOffset + full.byteLength))).toThrow(/count|size|limit/i);
  });

  it('rejects a binary PLY whose face list overruns the buffer', () => {
    // header only + 3 floats for one vertex; face element claims 1 face with list that cannot fit
    const head = new TextEncoder().encode(
      'ply\nformat binary_little_endian 1.0\n' +
      'element vertex 1\nproperty float x\nproperty float y\nproperty float z\n' +
      'element face 1\nproperty list uchar int vertex_indices\nend_header\n',
    );
    const body = new ArrayBuffer(12); // one vertex only
    const out = new Uint8Array(head.length + body.byteLength);
    out.set(head, 0);
    expect(() => parsePLY(out.buffer)).toThrow(/count|size|early|limit/i);
  });
});
