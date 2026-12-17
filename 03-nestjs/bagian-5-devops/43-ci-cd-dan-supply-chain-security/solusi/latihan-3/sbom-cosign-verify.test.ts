import assert from 'node:assert/strict';
import { test } from 'node:test';

function verifyReleaseArtifact(imageRef: string, sbomFormat: string, cosignVerified: boolean): boolean {
  return imageRef.includes('@sha256:') && ['spdx', 'cyclonedx'].includes(sbomFormat) && cosignVerified;
}

test('Artefak rilis wajib punya digest sha256, SBOM, dan cosign', () => {
  assert.equal(verifyReleaseArtifact('ghcr.io/antrerapi/api@sha256:9f86d', 'cyclonedx', true), true);
  assert.equal(verifyReleaseArtifact('ghcr.io/antrerapi/api:latest', 'cyclonedx', true), false);
});
