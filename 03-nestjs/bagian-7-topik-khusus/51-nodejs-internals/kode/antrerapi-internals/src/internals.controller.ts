import { Controller, Get, Query } from '@nestjs/common';
import { NodeInternalsService } from './node-internals.service.js';

@Controller('internals')
export class InternalsController {
  constructor(private readonly service: NodeInternalsService) {}

  @Get('export-csv')
  exportCsv(@Query('rows') rows = '100') {
    const count = Math.max(1, Math.min(100_000, Number.parseInt(rows, 10) || 100));
    return this.service.streamCsvWithBackpressure(count);
  }

  @Get('diagnostics')
  diagnostics() {
    return this.service.sampleDiagnostics();
  }
}
