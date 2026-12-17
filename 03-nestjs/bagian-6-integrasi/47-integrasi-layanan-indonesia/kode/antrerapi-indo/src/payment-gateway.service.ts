import { Injectable, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export type PaymentStatus =
  | 'PENDING'
  | 'PAID'
  | 'EXPIRED'
  | 'FAILED'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';

export interface MidtransWebhookPayload {
  order_id: string;
  status_code: string;
  gross_amount: string;
  transaction_status: string;
  transaction_id?: string;
  fraud_status?: string;
  signature_key: string;
}

export interface XenditWebhookPayload {
  id: string;
  external_id: string;
  status: 'PENDING' | 'PAID' | 'SETTLED' | 'EXPIRED';
  amount: number;
}

function safeEqualHex(actual: string, expected: string): boolean {
  const a = Buffer.from(actual.toLowerCase(), 'utf8');
  const b = Buffer.from(expected.toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function safeEqualUtf8(actual: string, expected: string): boolean {
  const a = Buffer.from(actual, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

@Injectable()
export class PaymentGatewayIntegrationService {
  private readonly orderStates = new Map<string, PaymentStatus>();
  private readonly processedKeys = new Set<string>();
  private readonly sentTemplates: Array<{
    tenantSlug: string;
    phoneNumberId: string;
    to: string;
    templateName: string;
    category: 'utility';
    status: 'sent' | 'delivered' | 'read' | 'failed';
  }> = [];
  private readonly sentEmails = new Map<string, { to: string; subject: string }>();

  private readonly phoneTenantMap = new Map<string, string>([
    ['pn-platform-shared', 'salon-melati'],
    ['pn-klinik-senja-01', 'klinik-senja'],
  ]);

  verifyMidtransSignature(payload: MidtransWebhookPayload, serverKey: string): boolean {
    const raw = `${payload.order_id}${payload.status_code}${payload.gross_amount}${serverKey}`;
    const expected = createHash('sha512').update(raw, 'utf8').digest('hex');
    return safeEqualHex(payload.signature_key, expected);
  }

  mapMidtransStatus(transactionStatus: string, fraudStatus?: string): PaymentStatus {
    if (transactionStatus === 'settlement') return 'PAID';
    if (transactionStatus === 'capture') {
      if (fraudStatus === 'deny') return 'FAILED';
      if (fraudStatus === 'challenge') return 'PENDING';
      return 'PAID';
    }
    if (transactionStatus === 'pending') return 'PENDING';
    if (transactionStatus === 'expire') return 'EXPIRED';
    if (transactionStatus === 'deny' || transactionStatus === 'cancel') return 'FAILED';
    if (transactionStatus === 'partial_refund') return 'PARTIALLY_REFUNDED';
    if (transactionStatus === 'refund') return 'REFUNDED';
    throw new BadRequestException(`Status Midtrans tidak dikenal: ${transactionStatus}`);
  }

  mapXenditStatus(status: XenditWebhookPayload['status']): PaymentStatus {
    switch (status) {
      case 'PAID':
      case 'SETTLED':
        return 'PAID';
      case 'PENDING':
        return 'PENDING';
      case 'EXPIRED':
        return 'EXPIRED';
    }
  }

  canTransition(current: PaymentStatus | undefined, next: PaymentStatus): boolean {
    if (!current) return true;
    if (current === next) return true;
    const allowed: Record<PaymentStatus, PaymentStatus[]> = {
      PENDING: ['PAID', 'EXPIRED', 'FAILED'],
      PAID: ['PARTIALLY_REFUNDED', 'REFUNDED'],
      PARTIALLY_REFUNDED: ['REFUNDED'],
      EXPIRED: [],
      FAILED: [],
      REFUNDED: [],
    };
    return allowed[current].includes(next);
  }

  handleMidtransWebhook(
    payload: MidtransWebhookPayload,
    serverKey: string,
    confirmedApiStatus?: PaymentStatus,
  ) {
    if (!this.verifyMidtransSignature(payload, serverKey)) {
      throw new UnauthorizedException('Signature Midtrans tidak valid');
    }
    const idempotencyKey = `midtrans:${payload.order_id}:${payload.transaction_status}:${payload.fraud_status ?? ''}:${payload.transaction_id ?? ''}`;
    if (this.processedKeys.has(idempotencyKey)) {
      return {
        orderId: payload.order_id,
        status: this.orderStates.get(payload.order_id) ?? 'PENDING',
        applied: false,
        duplicate: true,
      };
    }

    const mapped = this.mapMidtransStatus(payload.transaction_status, payload.fraud_status);
    const targetStatus = confirmedApiStatus ?? mapped;
    const current = this.orderStates.get(payload.order_id);

    if (!this.canTransition(current, targetStatus)) {
      this.processedKeys.add(idempotencyKey);
      return {
        orderId: payload.order_id,
        status: current,
        applied: false,
        ignoredOutOfOrder: true,
      };
    }

    this.orderStates.set(payload.order_id, targetStatus);
    this.processedKeys.add(idempotencyKey);
    return {
      orderId: payload.order_id,
      status: targetStatus,
      applied: true,
      duplicate: false,
    };
  }

  handleXenditWebhook(
    payload: XenditWebhookPayload,
    callbackToken: string,
    expectedToken: string,
  ) {
    if (!callbackToken || !safeEqualUtf8(callbackToken, expectedToken)) {
      throw new UnauthorizedException('x-callback-token Xendit tidak valid');
    }
    const idempotencyKey = `xendit:${payload.id}:${payload.status}`;
    if (this.processedKeys.has(idempotencyKey)) {
      return {
        orderId: payload.external_id,
        status: this.orderStates.get(payload.external_id) ?? 'PENDING',
        applied: false,
        duplicate: true,
      };
    }

    const targetStatus = this.mapXenditStatus(payload.status);
    const current = this.orderStates.get(payload.external_id);
    if (!this.canTransition(current, targetStatus)) {
      this.processedKeys.add(idempotencyKey);
      return {
        orderId: payload.external_id,
        status: current,
        applied: false,
        ignoredOutOfOrder: true,
      };
    }

    this.orderStates.set(payload.external_id, targetStatus);
    this.processedKeys.add(idempotencyKey);
    return {
      orderId: payload.external_id,
      status: targetStatus,
      applied: true,
      duplicate: false,
    };
  }

  verifyWhatsAppChallenge(mode: string, verifyToken: string, challenge: string, expectedToken: string): string {
    if (mode !== 'subscribe' || !safeEqualUtf8(verifyToken, expectedToken)) {
      throw new UnauthorizedException('Verifikasi challenge WhatsApp gagal');
    }
    return challenge;
  }

  verifyWhatsAppSignature(rawBody: Buffer, signatureHeader: string, appSecret: string): boolean {
    if (!signatureHeader.startsWith('sha256=')) return false;
    const providedHex = signatureHeader.slice('sha256='.length);
    const expectedHex = createHmac('sha256', appSecret).update(rawBody).digest('hex');
    return safeEqualHex(providedHex, expectedHex);
  }

  sendWhatsAppUtilityTemplate(input: {
    phoneNumberId: string;
    to: string;
    templateName: 'booking_reminder_h1' | 'booking_reminder_2h' | 'booking_confirmed';
  }) {
    const tenantSlug = this.phoneTenantMap.get(input.phoneNumberId);
    if (!tenantSlug) {
      throw new BadRequestException(`phone_number_id tidak terdaftar: ${input.phoneNumberId}`);
    }
    const record = {
      tenantSlug,
      phoneNumberId: input.phoneNumberId,
      to: input.to,
      templateName: input.templateName,
      category: 'utility' as const,
      status: 'sent' as const,
    };
    this.sentTemplates.push(record);
    return record;
  }

  sendTransactionalEmail(idempotencyKey: string, to: string, subject: string) {
    const existing = this.sentEmails.get(idempotencyKey);
    if (existing) {
      return { delivered: false, deduplicated: true, ...existing };
    }
    const entry = { to, subject };
    this.sentEmails.set(idempotencyKey, entry);
    return { delivered: true, deduplicated: false, ...entry };
  }
}
