// File: antrerapi-data/src/common/validation.ts
import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

export function parseOrThrow<T>(schema: z.ZodType<T>, raw: unknown): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path.join('.');
    const message = issue?.message ?? 'Input tidak valid.';
    throw new BadRequestException(field ? `${field}: ${message}` : message);
  }
  return parsed.data;
}

/** Bilangan bulat positif dari query string. "1e3", "0x10", "-1", dan " 5" ditolak. */
export function positiveIntParam(max: number) {
  return z
    .string()
    .regex(/^[1-9]\d{0,8}$/, 'Harus bilangan bulat positif.')
    .transform(Number)
    .refine((value) => value <= max, `Maksimal ${max}.`);
}

/** Tanggal kalender YYYY-MM-DD yang benar-benar ada, dibatasi ke abad ini. */
export const dateParam = z.iso
  // abort: refine di tingkat object tidak boleh jalan atas tanggal yang rusak.
  .date({ error: 'Format tanggal harus YYYY-MM-DD.', abort: true })
  .refine((value) => value.startsWith('20'), {
    error: 'Tahun harus antara 2000 dan 2099.',
    abort: true,
  });

export const uuidParam = z.uuid('Harus berupa UUID.');

/** Offset pagination: ?page=1&size=20 */
export const pageQuerySchema = z.strictObject({
  page: positiveIntParam(10_000).default(1),
  size: positiveIntParam(100).default(20),
});

export interface Page<T> {
  data: T[];
  page: number;
  size: number;
  total: number;
}
