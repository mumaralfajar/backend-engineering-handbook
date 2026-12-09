// File: antrerapi-data/src/app.module.ts
import { type DynamicModule, Module } from '@nestjs/common';
import { AvailabilityModule } from './availability/availability.module.js';
import { BookingModule } from './booking/booking.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { ClockModule } from './common/clock.js';
import { CustomerModule } from './customer/customer.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ReportModule } from './report/report.module.js';
import { StaffModule } from './staff/staff.module.js';
import { TenancyModule } from './tenancy/tenant.service.js';

@Module({})
export class AppModule {
  public static forRoot(databaseUrl?: string): DynamicModule {
    return {
      module: AppModule,
      imports: [
        PrismaModule.forRoot(databaseUrl),
        TenancyModule,
        ClockModule,
        CatalogModule,
        StaffModule,
        BookingModule,
        CustomerModule,
        ReportModule,
        AvailabilityModule,
      ],
    };
  }
}
