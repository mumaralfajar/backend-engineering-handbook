// File: antrerapi-data/src/staff/staff.module.ts
import { Module } from '@nestjs/common';
import { StaffController } from './staff.controller.js';
import { StaffDirectoryService } from './staff.service.js';

@Module({ controllers: [StaffController], providers: [StaffDirectoryService] })
export class StaffModule {}
