import { BadRequestException, HttpStatus, Injectable } from '@nestjs/common';

export type WaTemplateName = 'booking_confirmed' | 'booking_reminder_h1' | 'booking_reminder_2h';

export interface NotificationMessage {
  channel: 'EMAIL' | 'WHATSAPP';
  tenantId: string;
  recipient: string;
  subjectOrTemplate: string;
  bodyOrParams: Record<string, unknown>;
}

const VALID_TEMPLATES = new Set<WaTemplateName>([
  'booking_confirmed',
  'booking_reminder_h1',
  'booking_reminder_2h',
]);

@Injectable()
export class NotificationService {
  private readonly outbox: NotificationMessage[] = [];
  private readonly waUsageByTenant = new Map<string, number>();
  private readonly monthlyLimit = 2;

  sendEmail(tenantId: string, to: string, subject: string, textBody: string): NotificationMessage {
    const msg: NotificationMessage = {
      channel: 'EMAIL',
      tenantId,
      recipient: to,
      subjectOrTemplate: subject,
      bodyOrParams: { text: textBody },
    };
    this.outbox.push(msg);
    return msg;
  }

  sendWhatsAppTemplate(
    tenantId: string,
    phone: string,
    template: WaTemplateName,
    params: Record<string, string>,
  ): NotificationMessage {
    if (!VALID_TEMPLATES.has(template)) {
      throw new BadRequestException('Template WhatsApp tidak terdaftar.');
    }

    const used = this.waUsageByTenant.get(tenantId) ?? 0;
    if (used >= this.monthlyLimit) {
      throw new BadRequestException({
        type: 'https://antrerapi.test/errors/wa-quota-exceeded',
        title: 'Quota Exceeded',
        status: HttpStatus.BAD_REQUEST,
        detail: `Kuota pesan WhatsApp tenant ${tenantId} telah mencapai batas.`,
      });
    }

    this.waUsageByTenant.set(tenantId, used + 1);
    const msg: NotificationMessage = {
      channel: 'WHATSAPP',
      tenantId,
      recipient: phone,
      subjectOrTemplate: template,
      bodyOrParams: params,
    };
    this.outbox.push(msg);
    return msg;
  }

  listOutbox(): NotificationMessage[] {
    return [...this.outbox];
  }

  reset(): void {
    this.outbox.length = 0;
    this.waUsageByTenant.clear();
  }
}
