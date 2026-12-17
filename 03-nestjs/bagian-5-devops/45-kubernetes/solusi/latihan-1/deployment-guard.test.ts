import assert from 'node:assert/strict';
import { test } from 'node:test';

interface PodSpec {
  liveness: boolean;
  readiness: boolean;
  limits: boolean;
  nonRoot: boolean;
}

function isProductionPodReady(spec: PodSpec): boolean {
  return spec.liveness && spec.readiness && spec.limits && spec.nonRoot;
}

test('Deployment Pod wajib memenuhi probe, resource limits, dan runAsNonRoot', () => {
  assert.equal(isProductionPodReady({ liveness: true, readiness: true, limits: true, nonRoot: true }), true);
  assert.equal(isProductionPodReady({ liveness: true, readiness: false, limits: true, nonRoot: true }), false);
});
