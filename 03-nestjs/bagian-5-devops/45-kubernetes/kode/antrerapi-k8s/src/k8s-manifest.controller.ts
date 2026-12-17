import { Body, Controller, Post } from '@nestjs/common';
import { type HelmChartSpec, K8sManifestService } from './k8s-manifest.service.js';

@Controller('v1/k8s')
export class K8sManifestController {
  constructor(private readonly k8s: K8sManifestService) {}

  @Post('validate-helm')
  validate(@Body() spec: HelmChartSpec) {
    return this.k8s.validateHelmSpec(spec);
  }
}
