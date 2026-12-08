// File: antrerapi-pipeline/src/context/request-context.ts
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Tenant } from '../tenancy/tenant-directory.js';

export interface RequestStore {
  readonly requestId: string;
  tenant?: Tenant;
}

// Satu instance untuk seluruh proses; isinya terpisah per rantai async.
export const requestStorage = new AsyncLocalStorage<RequestStore>();

export function currentRequestId(): string | undefined {
  return requestStorage.getStore()?.requestId;
}

// Header untuk panggilan keluar, dibaca dari konteks tanpa parameter tambahan.
export function outgoingHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  const requestId = currentRequestId();
  const tenant = requestStorage.getStore()?.tenant;
  if (requestId) {
    headers['X-Request-Id'] = requestId;
  }
  if (tenant) {
    headers['X-Tenant'] = tenant.slug;
  }
  return headers;
}
