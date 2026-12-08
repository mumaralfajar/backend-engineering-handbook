// File: antrerapi-validation/src/bookings/bookings.controller.ts
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
type SchemaArg = Extract<Parameters<typeof ApiBody>[0], { schema?: unknown }>['schema'];
import {
  type CreateBookingInput,
  type ListBookingsQuery,
  bookingIdParamSchema,
  createBookingOpenApiSchema,
  createBookingSchema,
  listBookingsQuerySchema,
} from './booking.schemas.js';
import { type BookingDto, BookingService } from './booking.service.js';

export interface HeaderWriter {
  setHeader(name: string, value: string): unknown;
}

@ApiTags('Booking AntreRapi (Zod Standard Schema)')
@Controller('bookings')
export class BookingsController {
  private readonly service: BookingService;

  constructor(@Inject(BookingService) service: BookingService) {
    this.service = service;
  }

  @Get()
  @ApiOperation({ summary: 'Daftar booking multi-tenant dengan query schema Zod' })
  @ApiQuery({ name: 'tenant', required: false, enum: ['salon-melati', 'studio-senja'] })
  @ApiResponse({ status: 200, description: 'Daftar booking berhasil dimuat' })
  @ApiResponse({ status: 400, description: 'Query parameter gagal Standard Schema' })
  list(
    @Query({ schema: listBookingsQuerySchema }) query: ListBookingsQuery,
  ): BookingDto[] {
    return this.service.list(query.tenant);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detail booking berdasarkan ID tervalidasi Zod' })
  @ApiParam({ name: 'id', example: 'BKG-2026-001' })
  @ApiResponse({ status: 200, description: 'Booking ditemukan' })
  @ApiResponse({ status: 404, description: 'Booking tidak ditemukan (RFC 9457)' })
  findOne(
    @Param('id', { schema: bookingIdParamSchema }) id: string,
  ): BookingDto {
    return this.service.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Membuat booking slot baru (Standard Schema Zod + ProblemDetails)' })
  @ApiBody({ schema: createBookingOpenApiSchema as unknown as SchemaArg })
  @ApiResponse({ status: 201, description: 'Booking berhasil dibuat' })
  @ApiResponse({ status: 400, description: 'Validasi skema gagal (RFC 9457)' })
  @ApiResponse({ status: 409, description: 'Bentrok jadwal slot (RFC 9457)' })
  @ApiResponse({ status: 422, description: 'Durasi slot melebihi batas (RFC 9457)' })
  create(
    @Body({ schema: createBookingSchema }) body: CreateBookingInput,
    @Res({ passthrough: true }) res: HeaderWriter,
  ): BookingDto {
    const created = this.service.create(body);
    res.setHeader('Location', `/bookings/${created.id}`);
    return created;
  }

  @Post('diagnostics/crash')
  @ApiOperation({ summary: 'Simulasi kegagalan server untuk verifikasi sanitasi error 500' })
  @ApiResponse({ status: 500, description: 'Kesalahan internal server tersanitasi (RFC 9457)' })
  simulateCrash(): never {
    throw new Error('Koneksi Redis redis://internal-prod:6379 gagal (rahasia).');
  }
}
