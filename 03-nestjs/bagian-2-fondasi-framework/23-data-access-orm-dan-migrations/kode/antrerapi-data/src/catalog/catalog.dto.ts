// File: antrerapi-data/src/catalog/catalog.dto.ts
import { z } from 'zod';

// Batas atas kolom BIGINT PostgreSQL (int8).
const MAX_BIGINT = 9223372036854775807n;

const codeSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9-]{2,32}$/, 'Kode harus 2-32 karakter: huruf, angka, atau tanda hubung.');

const nameSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  // PostgreSQL menolak karakter NUL di kolom teks.
  .refine((value) => !value.includes('\u0000'), 'Nama tidak boleh berisi karakter NUL.');

const priceIdrSchema = z.union(
  [
    z.string().refine((value) => /^\d{1,19}$/.test(value) && BigInt(value) <= MAX_BIGINT),
    z.number().int().nonnegative(),
  ],
  { error: 'Harga harus bilangan bulat rupiah dari 0 sampai batas BIGINT.' },
);

export const createServiceSchema = z.object({
  code: codeSchema,
  name: nameSchema,
  durationMinutes: z.number().int().positive().max(480),
  bufferMinutes: z.number().int().min(0).max(120).optional().default(0),
  priceIdr: priceIdrSchema,
});

export const updateServiceSchema = z.object({
  name: nameSchema.optional(),
  durationMinutes: z.number().int().positive().max(480).optional(),
  bufferMinutes: z.number().int().min(0).max(120).optional(),
  priceIdr: priceIdrSchema.optional(),
  isActive: z.boolean().optional(),
});

export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;

export interface ServiceItemDto {
  id: string;
  tenantSlug: string;
  code: string;
  name: string;
  durationMinutes: number;
  bufferMinutes: number;
  priceIdr: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceItemRow {
  id: string;
  code: string;
  name: string;
  durationMinutes: number;
  bufferMinutes: number;
  priceIdr: bigint;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function toServiceItemDto(tenantSlug: string, row: ServiceItemRow): ServiceItemDto {
  return {
    id: row.id,
    tenantSlug,
    code: row.code,
    name: row.name,
    durationMinutes: row.durationMinutes,
    bufferMinutes: row.bufferMinutes,
    // bigint tidak bisa diserialisasi langsung oleh JSON.stringify, ubah eksplisit ke string.
    priceIdr: row.priceIdr.toString(),
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
