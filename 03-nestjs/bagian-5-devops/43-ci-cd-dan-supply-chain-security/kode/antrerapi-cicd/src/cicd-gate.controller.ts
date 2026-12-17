import { Body, Controller, Post } from '@nestjs/common';
import { CicdGateService, type PipelineEvaluationInput } from './cicd-gate.service.js';

@Controller('v1/cicd')
export class CicdGateController {
  constructor(private readonly gateService: CicdGateService) {}

  @Post('evaluate')
  evaluate(@Body() body: PipelineEvaluationInput) {
    return this.gateService.evaluate(body);
  }
}
