import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from 'vitest';

import { NetCDFReader } from '../parser.ts';

const pathFiles = join(import.meta.dirname, 'data');

test('Throws on non NetCDF file', () => {
  const data = readFileSync(join(pathFiles, 'not_nc.txt'));

  expect(() => new NetCDFReader(data)).toThrow(
    'Not a valid NetCDF v3.x file: should start with CDF',
  );
});

test('read header information', () => {
  // https://www.unidata.ucar.edu/software/netcdf/examples/files.html
  // https://www.unidata.ucar.edu/software/netcdf/examples/madis-sao.cdl
  const reader = new NetCDFReader(
    readFileSync(join(pathFiles, 'madis-sao.nc')),
  );

  expect(reader.version).toBe('classic format');
  expect(reader.recordDimension).toStrictEqual({
    length: 178,
    id: 21,
    name: 'recNum',
    recordStep: 1220,
  });
  expect(reader.dimensions).toStrictEqual([
    { name: 'maxAutoStaLen', size: 6 },
    { name: 'maxAutoWeather', size: 5 },
    { name: 'maxAutoWeaLen', size: 12 },
    { name: 'maxCldTypeLen', size: 5 },
    { name: 'maxCloudTypes', size: 5 },
    { name: 'maxDataSrcLen', size: 8 },
    { name: 'maxRepLen', size: 5 },
    { name: 'maxSAOLen', size: 256 },
    { name: 'maxSkyCover', size: 5 },
    { name: 'maxSkyLen', size: 8 },
    { name: 'maxSkyMethLen', size: 3 },
    { name: 'maxStaNamLen', size: 5 },
    { name: 'maxWeatherNum', size: 5 },
    { name: 'maxWeatherLen', size: 40 },
    { name: 'QCcheckNum', size: 10 },
    { name: 'QCcheckNameLen', size: 60 },
    { name: 'ICcheckNum', size: 55 },
    { name: 'ICcheckNameLen', size: 72 },
    { name: 'maxStaticIds', size: 350 },
    { name: 'totalIdLen', size: 6 },
    { name: 'nInventoryBins', size: 24 },
    { name: 'recNum', size: 0 },
  ]);

  expect(reader.globalAttributes[0]).toStrictEqual({
    name: 'cdlDate',
    type: 'char',
    value: '20010327',
  });
  expect(reader.globalAttributes[3]).toStrictEqual({
    name: 'filePeriod',
    type: 'int',
    value: 3600,
  });

  expect(reader.variables[0]).toStrictEqual({
    name: 'nStaticIds',
    dimensions: [],
    attributes: [
      {
        name: '_FillValue',
        type: 'int',
        value: 0,
      },
    ],
    type: 'int',
    size: 4,
    offset: 39208,
    record: false,
  });
  expect(reader.variables[11]).toStrictEqual({
    name: 'wmoId',
    dimensions: [21],
    attributes: [
      { name: 'long_name', type: 'char', value: 'WMO numeric station ID' },
      { name: '_FillValue', type: 'int', value: -2147483647 },
      { name: 'valid_range', type: 'int', value: [1, 89999] },
      { name: 'reference', type: 'char', value: 'station table' },
    ],
    type: 'int',
    size: 4,
    offset: 48884,
    record: true,
  });
});

test('read non-record variable', () => {
  const reader = new NetCDFReader(
    readFileSync(join(pathFiles, 'madis-sao.nc')),
  );

  expect(reader.getDataVariable('nStaticIds')).toStrictEqual([145]);
});

test('read padded shorts and signed bytes without alignment padding (#39)', () => {
  const file = Buffer.from(
    'Q0RGAQAAAAAAAAAKAAAAAQAAAAF4AAAAAAAAAwAAAAAAAAAAAAAACwAAAAIAAAAFbGV2ZWwAAAAAAAABAAAAAAAAAAAAAAAAAAAAAwAAAAgAAAB4AAAABGZsYWcAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAQAAACAAAoAFAAegAH/AAGB',
    'base64',
  );
  const reader = new NetCDFReader(file);

  expect.soft(reader.getDataVariable('level')).toStrictEqual([10, 20, 30]);
  expect.soft(reader.getDataVariable('flag')).toStrictEqual([-1, 0, 1]);
});

test('skip padding between interleaved record variables (#39)', () => {
  // scipy.io.netcdf_file, two records of level(3), flag, code(2) and mask(3).
  const file = Buffer.from(
    'Q0RGAQAAAAIAAAAKAAAAAwAAAAR0aW1lAAAAAAAAAAF4AAAAAAAAAwAAAAF5AAAAAAAAAgAAAAwAAAACAAAAA21pbgAAAAABAAAAAf8AAAAAAAAFcmFuZ2UAAAAAAAABAAAAAoB/AAAAAAALAAAABAAAAAVsZXZlbAAAAAAAAAIAAAAAAAAAAQAAAAAAAAAAAAAAAwAAAAgAAAEQAAAABGZsYWcAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAQAAAEYAAAABGNvZGUAAAACAAAAAAAAAAIAAAAAAAAAAAAAAAIAAAAEAAABHAAAAARtYXNrAAAAAgAAAAAAAAABAAAAAAAAAAAAAAABAAAABAAAASAACgAUAB6AAf+BgYFhYgAAgAB/gQAoADIAPIABAYGBgWNkAAAB/wKB',
    'base64',
  );
  const reader = new NetCDFReader(file);

  expect(reader.recordDimension.recordStep).toBe(20);
  expect.soft(reader.getDataVariable('level')).toStrictEqual([
    [10, 20, 30],
    [40, 50, 60],
  ]);
  expect.soft(reader.getDataVariable('flag')).toStrictEqual([-1, 1]);
  expect.soft(reader.getDataVariable('code')).toStrictEqual(['ab', 'cd']);
  expect.soft(reader.getDataVariable('mask')).toStrictEqual([
    [-128, 0, 127],
    [1, -1, 2],
  ]);
  expect.soft(reader.getAttribute('min')).toBe(-1);
  expect.soft(reader.getAttribute('range')).toStrictEqual([-128, 127]);
});

test('read 2 dimensional variable', () => {
  const reader = new NetCDFReader(readFileSync(join(pathFiles, 'ichthyop.nc')));

  expect(reader.getDataVariable('time')).toHaveLength(49);
  expect(reader.getDataVariable('time')[0]).toBe(1547070300);
  expect(reader.getDataVariable('lat')).toHaveLength(49);
  expect(reader.getDataVariable('lat')[0]).toHaveLength(1000);

  const lat = reader.getDataVariable('lat')[0] as number[];

  expect(lat[0]).toBe(53.26256561279297);
});

test('read record variable with string', () => {
  const reader = new NetCDFReader(
    readFileSync(join(pathFiles, 'madis-sao.nc')),
  );

  const record = reader.getDataVariable('wmoId');

  expect(record[0]).toBe(71419);
  expect(record[1]).toBe(71415);
  expect(record[2]).toBe(71408);
});

test('read non-record variable with object', () => {
  const reader = new NetCDFReader(
    readFileSync(join(pathFiles, 'madis-sao.nc')),
  );
  const variables = reader.variables;

  const withString = reader.getDataVariable('staticIds');
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const withObject = reader.getDataVariable(variables[1]!);

  expect(withString[0]).toBe('W');
  expect(withString[1]).toBe('A');
  expect(withString[2]).toBe('F');
  expect(withString[0]).toBe(withObject[0]);
  expect(withString[1]).toBe(withObject[1]);
  expect(withString[2]).toBe(withObject[2]);
});

test('read non-existent variable string', () => {
  const reader = new NetCDFReader(
    readFileSync(join(pathFiles, 'madis-sao.nc')),
  );

  expect(reader.getDataVariable.bind(reader, "n'importe quoi")).toThrow(
    'Not a valid NetCDF v3.x file: variable not found',
  );
});

test('read 64 bit offset file', () => {
  const reader = new NetCDFReader(
    readFileSync(join(pathFiles, 'model1_md2.nc')),
  );

  expect(reader.version).toBe('64-bit offset format');
  expect(reader.getDataVariable('cell_spatial')).toStrictEqual(['a', 'b', 'c']);
  expect(reader.getDataVariable('cell_angular')).toStrictEqual(
    Array.from('alphabeta gamma'),
  );
  expect(reader.getDataVariableAsString('cell_angular')).toBe(
    'alphabeta gamma',
  );
});

test('read agilent hplc file file', () => {
  const reader = new NetCDFReader(
    readFileSync(join(pathFiles, 'agilent_hplc.cdf')),
  );

  expect(reader.version).toBe('classic format');

  const variables = [];

  for (const variable of reader.variables) {
    const value = reader.getDataVariable(variable);
    variables.push({ value, ...variable });
  }

  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  expect(variables[3]!.value).toStrictEqual([0.012000000104308128]);
  expect(variables).toHaveLength(24);
  expect(reader.getDataVariable('ordinate_values')).toHaveLength(4651);
});
