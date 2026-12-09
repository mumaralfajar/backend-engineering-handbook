// File: antrerapi-data/src/report/report.module.ts
import { Module } from '@nestjs/common';
import { ReportController } from './report.controller.js';

@Module({ controllers: [ReportController] })
export class ReportModule {}
