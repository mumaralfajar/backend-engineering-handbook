// File: solusi/latihan-3/src/outlet.controller.ts
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { z } from 'zod';
import { type OutletBranch, Prisma } from './generated/prisma/client.js';
import { Latihan3PrismaService } from './prisma.service.js';

const capacitySchema = z.number().int().positive().max(1000);

const createOutletSchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9-]{2,24}$/, 'Kode outlet: 2-24 huruf, angka, atau "-".'),
  name: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .refine((value) => !value.includes('\u0000'), 'Nama tidak boleh berisi karakter NUL.'),
  capacity: capacitySchema,
});

const updateCapacitySchema = z.object({ capacity: capacitySchema });

function parseOrThrow<T>(schema: z.ZodType<T>, rawBody: unknown): T {
  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Payload tidak valid.');
  }
  return parsed.data;
}

@Controller('api/v1/outlets')
export class OutletController {
  private readonly prisma: Latihan3PrismaService;

  public constructor(@Inject(Latihan3PrismaService) prisma: Latihan3PrismaService) {
    this.prisma = prisma;
  }

  @Get()
  public async list(): Promise<OutletBranch[]> {
    return this.prisma.outletBranch.findMany({ orderBy: { code: 'asc' } });
  }

  @Post()
  public async create(@Body() rawBody: unknown): Promise<OutletBranch> {
    const body = parseOrThrow(createOutletSchema, rawBody);
    try {
      return await this.prisma.outletBranch.create({
        data: {
          code: body.code.toUpperCase(),
          name: body.name,
          capacity: body.capacity,
        },
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`Kode outlet ${body.code} sudah terdaftar.`);
      }
      throw error;
    }
  }

  @Patch(':code')
  public async updateCapacity(
    @Param('code') code: string,
    @Body() rawBody: unknown,
  ): Promise<OutletBranch> {
    const body = parseOrThrow(updateCapacitySchema, rawBody);
    const normalizedCode = code.trim().toUpperCase();
    // Parameter path juga input: karakter NUL yang lolos ke query berakhir sebagai 500.
    if (!/^[A-Z0-9-]{2,24}$/.test(normalizedCode)) {
      throw new NotFoundException('Outlet tidak ditemukan.');
    }
    try {
      return await this.prisma.outletBranch.update({
        where: { code: normalizedCode },
        data: { capacity: body.capacity },
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException(`Outlet ${code} tidak ditemukan.`);
      }
      throw error;
    }
  }
}
