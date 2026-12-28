import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from 'vitest';

import { NetCDFReader } from '../parser.ts';

const pathFiles = join(import.meta.dirname, 'data');

test('reads consecutive short triplets alongside a fixed variable', () => {
  const reader = new NetCDFReader(readFileSync(join(pathFiles, 'packed.nc')));

  // ncgen writes vsize = 8 but each record occupies only 6 bytes.
  expect(reader.getDataVariable('acceleration')).toStrictEqual([
    [10, -20, 30],
    [40, -50, 60],
    [70, -80, 90],
    [100, -110, 120],
  ]);
  expect(reader.recordDimension.recordStep).toBe(6);
  expect(reader.getDataVariable('scale')).toStrictEqual([0.25]);
});

test('rejects an unknown dimension when computing the packed size', () => {
  const file = readFileSync(join(pathFiles, 'packed.nc'));
  // The second dimension ID of acceleration(time, xyz) follows the
  // 12-byte name, dimension count, and time dimension ID.
  const xyzOffset = file.indexOf('acceleration') + 12 + 4 + 4;

  expect(file.readUInt32BE(xyzOffset)).toBe(1);

  file.writeUInt32BE(2, xyzOffset);

  expect(() => new NetCDFReader(file)).toThrow('unknown dimension 2');
});

test('reads one character per record in a 64-bit offset file', () => {
  const reader = new NetCDFReader(readFileSync(join(pathFiles, 'status.nc')));

  expect(reader.getDataVariable('state')).toStrictEqual(['A', 'B', 'C', 'D']);
  expect(reader.recordDimension.recordStep).toBe(1);
});

test('keeps one quality flag in each byte record', () => {
  const reader = new NetCDFReader(readFileSync(join(pathFiles, 'quality.nc')));

  expect(reader.recordDimension.recordStep).toBe(1);
  expect(reader.getDataVariable('quality').flat()).toStrictEqual([
    1, 2, 3, 4, 5,
  ]);
});

test('keeps padding between interleaved record variables', () => {
  const reader = new NetCDFReader(
    readFileSync(join(pathFiles, 'interleaved.nc')),
  );

  expect(reader.recordDimension.recordStep).toBe(12);
  expect(reader.getDataVariable('tick')).toStrictEqual([100, 105]);
});
