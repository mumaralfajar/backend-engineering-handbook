import { Body, Controller, Get, Post } from '@nestjs/common';
import { PerfService } from './perf.service.js';

@Controller('v1/perf')
export class PerfController {
  private readonly perf: PerfService;

  constructor(perf: PerfService) {
    this.perf = perf;
  }

  @Get('availability')
  availability() {
    const slots = ['09:00', '10:00', '11:00', '13:00', '14:00'];
    const booked = ['10:00', '13:00'];
    return this.perf.findAvailableIndexed(slots, booked);
  }

  @Post('benchmark')
  benchmark(@Body() body: { samplesMs: number[] }) {
    return {
      p50: this.perf.computePercentile(body.samplesMs, 50),
      p95: this.perf.computePercentile(body.samplesMs, 95),
      p99: this.perf.computePercentile(body.samplesMs, 99),
    };
  }
}
