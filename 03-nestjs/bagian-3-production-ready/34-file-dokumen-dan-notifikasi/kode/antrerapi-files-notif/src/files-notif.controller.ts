import { Body, Controller, Get, Inject, Param, Post, Query, Req } from '@nestjs/common';
import { z } from 'zod';
import { NotificationService, type WaTemplateName } from './notification.service.js';
import { StorageService } from './storage.service.js';

const UploadSchema = z.object({
  mimeType: z.string().min(1),
  contentBase64: z.string().min(1),
});

const NotifySchema = z.object({
  channel: z.enum(['EMAIL', 'WHATSAPP']),
  recipient: z.string().min(3),
  subjectOrTemplate: z.string().min(1),
  params: z.record(z.string(), z.string()).default({}),
});

interface ReqHeaders {
  headers: Record<string, string | string[] | undefined>;
}

@Controller('v1')
export class FilesNotifController {
  constructor(
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(NotificationService) private readonly notif: NotificationService,
  ) {}

  @Post('files/upload')
  upload(@Body() body: unknown, @Req() req: ReqHeaders) {
    const parsed = UploadSchema.parse(body);
    return this.storage.uploadDocument(this.tenant(req), parsed.mimeType, parsed.contentBase64);
  }

  @Post('exports/customer/:id')
  exportCustomer(@Param('id') id: string, @Req() req: ReqHeaders) {
    return this.storage.createExportSignedUrl(this.tenant(req), id, {
      customerId: id,
      tenantId: this.tenant(req),
      bookings: [{ code: 'MLT-1001', status: 'CONFIRMED' }],
    });
  }

  @Get('storage/download')
  download(@Query('key') key: string, @Query('exp') exp: string, @Query('sig') sig: string) {
    const obj = this.storage.downloadWithSignedUrl(key, Number(exp), sig);
    return {
      key: obj.key,
      contentType: obj.contentType,
      decoded: Buffer.from(obj.contentBase64, 'base64').toString('utf8'),
    };
  }

  @Post('notifications/send')
  send(@Body() body: unknown, @Req() req: ReqHeaders) {
    const parsed = NotifySchema.parse(body);
    const tenantId = this.tenant(req);
    if (parsed.channel === 'EMAIL') {
      return this.notif.sendEmail(tenantId, parsed.recipient, parsed.subjectOrTemplate, parsed.params.text ?? '');
    }
    return this.notif.sendWhatsAppTemplate(
      tenantId,
      parsed.recipient,
      parsed.subjectOrTemplate as WaTemplateName,
      parsed.params,
    );
  }

  @Get('notifications/outbox')
  outbox() {
    return this.notif.listOutbox();
  }

  private tenant(req: ReqHeaders): string {
    const val = req.headers['x-tenant-slug'] ?? 'salon-melati';
    return Array.isArray(val) ? val[0] : val;
  }
}
