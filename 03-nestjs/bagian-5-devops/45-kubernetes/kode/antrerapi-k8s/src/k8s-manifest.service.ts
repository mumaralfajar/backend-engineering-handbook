import { Injectable } from '@nestjs/common';

export interface HelmChartSpec {
  apiDeployment: {
    replicas: number;
    hasLivenessProbe: boolean;
    hasReadinessProbe: boolean;
    hasResourceLimits: boolean;
    runAsNonRoot: boolean;
    hpaMin: number;
    hpaMax: number;
  };
  workerDeployment: {
    separateFromApi: boolean;
    hasResourceLimits: boolean;
    runAsNonRoot: boolean;
  };
}

@Injectable()
export class K8sManifestService {
  validateHelmSpec(spec: HelmChartSpec): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    const { apiDeployment: api, workerDeployment: worker } = spec;

    if (!api.hasLivenessProbe || !api.hasReadinessProbe) {
      errors.push('API Deployment wajib memiliki livenessProbe dan readinessProbe');
    }
    if (!api.hasResourceLimits || !worker.hasResourceLimits) {
      errors.push('Semua Deployment wajib menetapkan resource limits');
    }
    if (!api.runAsNonRoot || !worker.runAsNonRoot) {
      errors.push('SecurityContext wajib runAsNonRoot: true');
    }
    if (!worker.separateFromApi) {
      errors.push('Worker BullMQ wajib dipisahkan dari Deployment API');
    }
    if (api.hpaMin < 2 || api.hpaMax < api.hpaMin) {
      errors.push('HPA API minimal 2 replika');
    }

    return { valid: errors.length === 0, errors };
  }
}
