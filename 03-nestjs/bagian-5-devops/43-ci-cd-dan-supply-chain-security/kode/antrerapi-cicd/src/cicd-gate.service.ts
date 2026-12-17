import { Injectable } from '@nestjs/common';

export interface PipelineEvaluationInput {
  bookingCoveragePct: number;
  billingCoveragePct: number;
  criticalOrHighCves: number;
  hasSbom: boolean;
  cosignSigned: boolean;
  imageRef: string;
}

export interface PipelineGateResult {
  passed: boolean;
  reasons: string[];
}

@Injectable()
export class CicdGateService {
  evaluate(input: PipelineEvaluationInput): PipelineGateResult {
    const reasons: string[] = [];
    if (input.bookingCoveragePct < 70) {
      reasons.push('Coverage modul Booking di bawah 70%');
    }
    if (input.billingCoveragePct < 70) {
      reasons.push('Coverage modul Billing di bawah 70%');
    }
    if (input.criticalOrHighCves > 0) {
      reasons.push(`Ditemukan ${input.criticalOrHighCves} CVE high/critical`);
    }
    if (!input.hasSbom) {
      reasons.push('SBOM belum dibuat');
    }
    if (!input.cosignSigned) {
      reasons.push('Image belum ditandatangani dengan cosign');
    }
    if (!input.imageRef.includes('@sha256:')) {
      reasons.push('Referensi image wajib memakai digest @sha256:');
    }

    return { passed: reasons.length === 0, reasons };
  }
}
