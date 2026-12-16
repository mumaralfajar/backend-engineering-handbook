import { BadRequestException, ForbiddenException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export const FILES_CLOCK = Symbol('FILES_CLOCK');
export const SIGNING_SECRET = Symbol('SIGNING_SECRET');

interface StoredObject {
  key: string;
  contentType: string;
  contentBase64: string;
}

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

@Injectable()
export class StorageService {
  private readonly objects = new Map<string, StoredObject>();

  constructor(
    @Inject(FILES_CLOCK) private readonly clock: () => Date,
    @Inject(SIGNING_SECRET) private readonly secret: string,
  ) {}

  uploadDocument(tenantId: string, mimeType: string, contentBase64: string): { objectKey: string; sizeBytes: number } {
    const buf = Buffer.from(contentBase64, 'base64');
    if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('Ukuran file wajib antara 1 byte hingga 2 MB.');
    }

    const isPng = mimeType === 'image/png' && buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const isPdf = mimeType === 'application/pdf' && buf.subarray(0, 5).toString('ascii') === '%PDF-';

    if (!isPng && !isPdf) {
      throw new BadRequestException({
        type: 'https://antrerapi.test/errors/invalid-file-signature',
        title: 'Bad Request',
        status: HttpStatus.BAD_REQUEST,
        detail: 'MIME type atau magic bytes file tidak sesuai (hanya PNG atau PDF valid).',
      });
    }

    const ext = isPng ? 'png' : 'pdf';
    const objectKey = `t/${tenantId}/uploads/${randomUUID()}.${ext}`;
    this.objects.set(objectKey, { key: objectKey, contentType: mimeType, contentBase64 });
    return { objectKey, sizeBytes: buf.length };
  }

  createExportSignedUrl(tenantId: string, customerId: string, payload: Record<string, unknown>) {
    const objectKey = `t/${tenantId}/exports/${customerId}-${randomUUID().slice(0, 8)}.json`;
    const jsonBase64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
    this.objects.set(objectKey, { key: objectKey, contentType: 'application/json', contentBase64: jsonBase64 });

    const exp = Math.floor(this.clock().getTime() / 1000) + 24 * 60 * 60; // 24 jam
    const sig = this.sign(objectKey, exp);
    return { objectKey, exp, sig, downloadPath: `/v1/storage/download?key=${encodeURIComponent(objectKey)}&exp=${exp}&sig=${sig}` };
  }

  downloadWithSignedUrl(objectKey: string, exp: number, sig: string): StoredObject {
    const expected = this.sign(objectKey, exp);
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new ForbiddenException('Signature signed URL tidak valid.');
    }

    const nowSec = Math.floor(this.clock().getTime() / 1000);
    if (nowSec > exp) {
      throw new ForbiddenException('Signed URL sudah kedaluwarsa (> 24 jam).');
    }

    const obj = this.objects.get(objectKey);
    if (!obj) {
      throw new NotFoundException('Objek tidak ditemukan di storage.');
    }
    return obj;
  }

  private sign(key: string, exp: number): string {
    return createHmac('sha256', this.secret).update(`${key}:${exp}`).digest('hex');
  }
}
