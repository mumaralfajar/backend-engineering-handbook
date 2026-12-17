import { Module } from '@nestjs/common';
import { K8sManifestController } from './k8s-manifest.controller.js';
import { K8sManifestService } from './k8s-manifest.service.js';

@Module({
  controllers: [K8sManifestController],
  providers: [K8sManifestService],
})
export class AppModule {}
