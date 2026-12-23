import type { IOBuffer } from 'iobuffer';

import type { Header, Variable } from './header.ts';
import { readType, str2num } from './types.ts';

// The header's vsize includes padding. Count only the elements in one record
// or the entire variable if it has no record dimension.
function elementCount(variable: Variable, dimensions: Header['dimensions']) {
  const ids = variable.record
    ? variable.dimensions.slice(1)
    : variable.dimensions;
  let count = 1;
  for (const id of ids) {
    const dimension = dimensions[id];
    if (!dimension) {
      throw new TypeError(
        `Not a valid NetCDF v3.x file: unknown dimension ${id}`,
      );
    }
    count *= dimension.size;
  }
  return count;
}

/**
 * Read data for the given non-record variable
 * @param buffer - Buffer for the file data
 * @param variable - Variable metadata
 * @param header - File header
 * @returns - Data of the element
 */
export function nonRecord(
  buffer: IOBuffer,
  variable: Variable,
  header: Header,
): Array<ReturnType<typeof readType>> {
  const type = str2num(variable.type);
  const size = elementCount(variable, header.dimensions);

  // iterates over the data
  const data = new Array(size);
  for (let i = 0; i < size; i++) {
    data[i] = readType(buffer, type, 1);
  }

  return data;
}

/**
 * Read data for the given record variable
 * @param buffer - Buffer for the file data
 * @param variable - Variable metadata
 * @param header - File header
 * @returns - Data of the element
 */
export function record(
  buffer: IOBuffer,
  variable: Variable,
  header: Header,
): Array<ReturnType<typeof readType>> {
  const type = str2num(variable.type);
  const width = elementCount(variable, header.dimensions);
  const { recordDimension } = header;

  // size of the data
  // TODO streaming data
  const size = recordDimension.length;

  // iterates over the data
  const data = new Array(size);
  const step = recordDimension.recordStep;
  if (step) {
    for (let i = 0; i < size; i++) {
      const currentOffset = buffer.offset;
      data[i] = readType(buffer, type, width);
      buffer.seek(currentOffset + step);
    }
  } else {
    throw new Error('recordDimension.recordStep is undefined');
  }

  return data;
}
