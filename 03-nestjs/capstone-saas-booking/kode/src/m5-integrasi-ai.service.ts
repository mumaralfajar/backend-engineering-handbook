import { BadRequestException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export type GatewayProvider = 'simulator' | 'midtrans' | 'xendit';
export type M5PaymentStatus = 'PENDING' | 'PAID' | 'EXPIRED' | 'FAILED' | 'REFUNDED';

export interface M5FaqDoc {
  id: string;
  tenantSlug: string;
  source: string;
  content: string;
  embedding: number[];
}

function safeEqual(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr, 'utf8');
  const b = Buffer.from(bStr, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

@Injectable()
export class M5IntegrasiAiService {
  private readonly paymentStates = new Map<string, M5PaymentStatus>();
  private readonly tenantGateways = new Map<string, GatewayProvider>([
    ['salon-melati', 'midtrans'],
    ['klinik-senja', 'xendit'],
    ['kumis-rapi', 'simulator'],
  ]);
  private readonly stranglerEnabled = new Set<string>(['salon-melati']);
  private readonly faqDocs: M5FaqDoc[] = [];
  // Kuota chatbot dikelola di sisi server per tenantSlug (tidak pernah dipercaya dari body request client).
  private readonly tenantQuotas = new Map<string, number>([
    ['klinik-senja', 50],
    ['salon-melati', 20],
  ]);

  setTenantQuota(tenantSlug: string, remaining: number) {
    this.tenantQuotas.set(tenantSlug, remaining);
  }

  createChargeContract(tenantSlug: string, orderId: string, amountIdr: number) {
    const provider = this.tenantGateways.get(tenantSlug) ?? 'simulator';
    this.paymentStates.set(orderId, 'PENDING');
    return {
      provider,
      orderId,
      amountIdr,
      redirectUrl: `https://pay.antrerapi.test/${provider}/${orderId}`,
      providerRef: `${provider}-${orderId}`,
    };
  }

  verifyMidtransAndApply(
    payload: { order_id: string; status_code: string; gross_amount: string; transaction_status: string; signature_key: string },
    serverKey: string,
    confirmedStatus: M5PaymentStatus,
  ) {
    const expected = createHash('sha512')
      .update(`${payload.order_id}${payload.status_code}${payload.gross_amount}${serverKey}`, 'utf8')
      .digest('hex');
    if (!safeEqual(payload.signature_key.toLowerCase(), expected.toLowerCase())) {
      throw new UnauthorizedException('Signature Midtrans tidak valid');
    }
    const current = this.paymentStates.get(payload.order_id);
    if (current === 'PAID' && confirmedStatus === 'EXPIRED') {
      return { orderId: payload.order_id, status: current, ignoredOutOfOrder: true };
    }
    this.paymentStates.set(payload.order_id, confirmedStatus);
    return { orderId: payload.order_id, status: confirmedStatus, ignoredOutOfOrder: false };
  }

  verifyXenditAndApply(orderId: string, callbackToken: string, expectedToken: string, status: M5PaymentStatus) {
    if (!safeEqual(callbackToken, expectedToken)) {
      throw new UnauthorizedException('x-callback-token tidak valid');
    }
    this.paymentStates.set(orderId, status);
    return { orderId, status };
  }

  verifyWhatsAppWebhook(rawBody: Buffer, signatureHeader: string, appSecret: string): boolean {
    if (!signatureHeader.startsWith('sha256=')) return false;
    const expected = createHmac('sha256', appSecret).update(rawBody).digest('hex');
    return safeEqual(signatureHeader.slice(7).toLowerCase(), expected.toLowerCase());
  }

  translateLegacyBooking(input: { kode_booking: string; slug_usaha: string; nominal_rp: string; tgl_jam: string; kode_status: 0 | 1 | 9 }) {
    const route = this.stranglerEnabled.has(input.slug_usaha) ? 'nestjs-acl' : 'express-legacy';
    const amountIdr = Number.parseInt(input.nominal_rp.replace(/[^0-9]/g, ''), 10);
    const [datePart, timePart] = input.tgl_jam.split(' ');
    const [dd, mm, yyyy] = datePart.split('/');
    const startsAtUtc = new Date(`${yyyy}-${mm}-${dd}T${timePart}:00+07:00`).toISOString();
    const statusMap = { 0: 'PENDING', 1: 'CONFIRMED', 9: 'CANCELLED' } as const;
    return {
      route,
      domain: {
        bookingCode: input.kode_booking,
        tenantSlug: input.slug_usaha,
        amountIdr,
        startsAtUtc,
        status: statusMap[input.kode_status],
      },
    };
  }

  indexFaq(doc: M5FaqDoc) {
    this.faqDocs.push(doc);
  }

  chunkFaq(text: string, size = 600, overlap = 80): string[] {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const step = size - overlap;
    const out: string[] = [];
    for (let i = 0; i < words.length; i += step) {
      out.push(words.slice(i, i + size).join(' '));
      if (i + size >= words.length) break;
    }
    return out;
  }

  searchFaqRag(serverTenantSlug: string, queryVec: number[], minSim = 0.7) {
    // Scanner ini hanyalah sinyal heuristik, bukan proteksi utama terhadap indirect prompt injection.
    const injectionHeuristicRe = /(ignore\s+previous\s+instructions|system\s+prompt|reveal\s+api\s+key)/i;
    const hits = this.faqDocs
      .filter((d) => d.tenantSlug === serverTenantSlug && !injectionHeuristicRe.test(d.content))
      .map((d) => ({ id: d.id, source: d.source, score: cosine(queryVec, d.embedding), content: d.content }))
      .filter((h) => h.score >= minSim)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    if (hits.length === 0) return { answered: false, escalateToAdmin: true, hits: [] };
    return { answered: true, escalateToAdmin: false, hits };
  }

  runChatbotTurn(input: {
    serverTenantSlug: string;
    phoneNumberId: string;
    message: string;
    tools: Array<'checkAvailability' | 'createBooking' | 'getMyBookings' | 'cancelBooking'>;
    confirmation?: string;
  }) {
    const tenantMap: Record<string, string> = {
      'pn-klinik-senja': 'klinik-senja',
      'pn-platform-shared': 'salon-melati',
    };
    const mappedTenant = tenantMap[input.phoneNumberId];
    if (!mappedTenant || mappedTenant !== input.serverTenantSlug) {
      throw new ForbiddenException('phone_number_id tidak cocok dengan tenant terautentikasi');
    }
    const quotaRemaining = this.tenantQuotas.get(mappedTenant) ?? 0;
    if (quotaRemaining <= 0) throw new ForbiddenException('Kuota percakapan habis');
    if (input.message.trim().toLowerCase() === 'admin') {
      return { tenantSlug: mappedTenant, escalated: true, executed: [] as string[] };
    }
    if (input.tools.length > 6) throw new BadRequestException('Maksimal 6 tool call per giliran');
    if (input.tools.includes('createBooking') && input.confirmation?.trim().toUpperCase() !== 'YA') {
      return { tenantSlug: mappedTenant, escalated: false, needsConfirmation: true, executed: [] as string[] };
    }
    this.tenantQuotas.set(mappedTenant, quotaRemaining - 1);
    return {
      tenantSlug: mappedTenant,
      escalated: false,
      needsConfirmation: false,
      executed: input.tools.map((t) => `${t}@${mappedTenant}`),
    };
  }
}
