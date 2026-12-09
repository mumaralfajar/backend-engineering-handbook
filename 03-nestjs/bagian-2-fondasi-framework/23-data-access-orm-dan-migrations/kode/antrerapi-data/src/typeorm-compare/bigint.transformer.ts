// File: antrerapi-data/src/typeorm-compare/bigint.transformer.ts
import type { ValueTransformer } from 'typeorm';

export const bigintTransformer: ValueTransformer = {
  to(value: bigint | number | string | null | undefined): string | null | undefined {
    if (value === null || value === undefined) {
      return value;
    }
    return BigInt(value).toString();
  },
  from(value: string | number | bigint | null | undefined): bigint | null | undefined {
    if (value === null || value === undefined) {
      return value;
    }
    return BigInt(value);
  },
};
