import { HttpStatus, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';

export const GATEWAY_SERVER_KEY = Symbol('GATEWAY_SERVER_KEY');

export interface PaymentWebhookPayload {
  order_id: string;
  status_code: string;
  gross_amount: string;
  transaction_status: string;
  signature_key: string;
}

@Injectable()
export class WebhookService {
  private readonly processedKeys = new Set<string>();
  private readonly orderStatus = new Map<string, string>();
  private readonly transitionCounts = new Map<string, number>();

  constructor(@Inject(GATEWAY_SERVER_KEY) private readonly serverKey: string) {}

  handleWebhook(payload: PaymentWebhookPayload): {
    accepted: boolean;
    duplicate: boolean;
    mappedStatus: string;
  } {
    if (!this.verifySignature(payload)) {
      throw new UnauthorizedException({
        type: 'https://antrerapi.test/errors/invalid-webhook-signature',
        title: 'Unauthorized',
        status: HttpStatus.UNAUTHORIZED,
        detail: 'Signature webhook tidak valid.',
      });
    }

    const dedupeKey = `${payload.order_id}:${payload.transaction_status}`;
    if (this.processedKeys.has(dedupeKey)) {
      return {
        accepted: true,
        duplicate: true,
        mappedStatus: this.orderStatus.get(payload.order_id) ?? 'UNKNOWN',
      };
    }

    this.processedKeys.add(dedupeKey);
    const mappedStatus = payload.transaction_status === 'settlement' ? 'PAID' : 'PENDING';
    this.orderStatus.set(payload.order_id, mappedStatus);
    this.transitionCounts.set(payload.order_id, (this.transitionCounts.get(payload.order_id) ?? 0) + 1);

    return { accepted: true, duplicate: false, mappedStatus };
  }

  getOrderSummary(orderId: string) {
    return {
      orderId,
      status: this.orderStatus.get(orderId) ?? 'UNKNOWN',
      transitions: this.transitionCounts.get(orderId) ?? 0,
    };
  }

  reset(): void {
    this.processedKeys.clear();
    this.orderStatus.clear();
    this.transitionCounts.clear();
  }

  private verifySignature(payload: PaymentWebhookPayload): boolean {
    const expected = createHash('sha512')
      .update(`${payload.order_id}${payload.status_code}${payload.gross_amount}${this.serverKey}`)
      .digest('hex');
    const a = Buffer.from(payload.signature_key, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
