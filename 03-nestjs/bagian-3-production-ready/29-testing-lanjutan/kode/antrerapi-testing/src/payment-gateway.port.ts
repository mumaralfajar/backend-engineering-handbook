import { createHash, timingSafeEqual } from 'node:crypto';

export interface MidtransNotificationPayload {
  order_id: string;
  status_code: string;
  gross_amount: string;
  transaction_status: string;
  signature_key: string;
}

export class PaymentContractVerifier {
  static sign(orderId: string, statusCode: string, grossAmount: string, serverKey: string): string {
    return createHash('sha512')
      .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
      .digest('hex');
  }

  static verify(payload: MidtransNotificationPayload, serverKey: string): boolean {
    const expected = PaymentContractVerifier.sign(
      payload.order_id,
      payload.status_code,
      payload.gross_amount,
      serverKey,
    );
    const a = Buffer.from(payload.signature_key, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
