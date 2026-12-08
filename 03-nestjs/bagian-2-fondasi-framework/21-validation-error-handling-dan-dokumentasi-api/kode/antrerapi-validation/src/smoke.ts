// File: antrerapi-validation/src/smoke.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { BookingService } from './bookings/booking.service.js';
import { createBookingSchema } from './bookings/booking.schemas.js';

async function runSmoke(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });
  try {
    const parsed = await createBookingSchema['~standard'].validate({
      tenant: 'studio-senja',
      customerName: 'Raka Pratama',
      serviceCode: 'LASH-LIFT',
      startIso: '2026-06-01T10:00:00+08:00',
      endIso: '2026-06-01T11:30:00+08:00',
      priceIdr: '225000',
    });

    if (parsed.issues) {
      throw new Error('Smoke Standard Schema gagal memvalidasi booking valid.');
    }

    const service = app.get(BookingService);
    const created = service.create(parsed.value);
    if (created.priceIdr !== '225000' || created.timeZone !== 'Asia/Makassar') {
      throw new Error('Smoke BookingService menghasilkan DTO tidak sesuai.');
    }

    console.log('ESM_VALIDATION_SMOKE_OK');
  } finally {
    await app.close();
  }
}

void runSmoke();
