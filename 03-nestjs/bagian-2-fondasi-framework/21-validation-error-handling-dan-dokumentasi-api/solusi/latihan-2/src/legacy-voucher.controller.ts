import {
  Body,
  Controller,
  Post,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { IsInt, Matches, Max, Min } from 'class-validator';

export class LegacyVoucherDto {
  @Matches(/^VCR-\d{4}$/, { message: 'Kode voucher wajib VCR-NNNN.' })
  voucherCode!: string;

  @IsInt()
  @Min(10000)
  @Max(500000)
  discountIdr!: number;
}

@Controller('vouchers')
export class LegacyVoucherController {
  @Post()
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      errorFormat: 'grouped',
    }),
  )
  create(@Body() dto: LegacyVoucherDto): LegacyVoucherDto {
    return dto;
  }
}
