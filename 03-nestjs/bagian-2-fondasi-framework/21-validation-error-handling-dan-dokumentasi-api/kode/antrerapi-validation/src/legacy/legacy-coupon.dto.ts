// File: antrerapi-validation/src/legacy/legacy-coupon.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, Matches, Max, Min } from 'class-validator';

export class LegacyCouponDto {
  @ApiProperty({ example: 'MELATI20', description: 'Kode promo huruf kapital dan angka' })
  @IsString({ message: 'Kode promo wajib berupa teks.' })
  @Matches(/^[A-Z0-9]{4,16}$/, {
    message: 'Kode promo wajib 4-16 huruf kapital atau angka.',
  })
  code!: string;

  @ApiProperty({ example: 15, minimum: 5, maximum: 50 })
  @IsInt({ message: 'Persentase diskon wajib bilangan bulat.' })
  @Min(5, { message: 'Diskon minimal 5%.' })
  @Max(50, { message: 'Diskon maksimal 50%.' })
  discountPercent!: number;
}
