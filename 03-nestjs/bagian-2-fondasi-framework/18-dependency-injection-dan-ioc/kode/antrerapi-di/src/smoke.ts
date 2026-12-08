// File: antrerapi-di/src/smoke.ts
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { PolicyService } from './policy/policy.module.js';
import { LifecycleTrackerService } from './scope/scope.module.js';
import {
  NOTIFIER_TOKEN,
  PRIMARY_NOTIFIER_ALIAS,
  type Notifier,
} from './tokens.js';

async function verifyStandaloneContext(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });

  const policyService = app.get(PolicyService);
  const quote = policyService.calculateQuote('salon-melati', 200000n);
  assert.equal(quote.totalPriceIdr, '210000');

  const notifier = app.get<Notifier>(NOTIFIER_TOKEN);
  const alias = app.get<Notifier>(PRIMARY_NOTIFIER_ALIAS);
  assert.equal(notifier, alias);

  const tracker = app.get(LifecycleTrackerService);
  assert.deepEqual(tracker.snapshot(), ['INIT']);

  await app.close();
  assert.deepEqual(tracker.snapshot(), ['INIT', 'DESTROY']);
  console.log('ESM_DI_SMOKE_OK');
}

await verifyStandaloneContext();
