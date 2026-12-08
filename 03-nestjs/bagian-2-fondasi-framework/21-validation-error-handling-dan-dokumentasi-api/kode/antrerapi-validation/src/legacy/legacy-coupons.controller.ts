// File: antrerapi-validation/src/legacy/legacy-coupons.controller.ts
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { LegacyCouponDto } from './legacy-coupon.dto.js';

@ApiTags('Legacy Coupons (class-validator + ValidationPipe)')
@Controller('legacy/coupons')
export class LegacyCouponsController {
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      errorFormat: 'grouped',
    }),
  )
  @ApiOperation({ summary: 'Endpoint codebase lama memakai ValidationPipe class-validator' })
  @ApiBody({ type: LegacyCouponDto })
  @ApiResponse({ status: 201, type: LegacyCouponDto })
  @ApiResponse({ status: 400, description: 'Gagal class-validator / properti asing ditolak' })
  registerCoupon(@Body() dto: LegacyCouponDto): LegacyCouponDto {
    return dto;
  }
}
