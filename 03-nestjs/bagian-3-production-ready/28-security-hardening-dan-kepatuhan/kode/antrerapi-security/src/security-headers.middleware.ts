import { ForbiddenException, HttpStatus, Injectable, type NestMiddleware } from '@nestjs/common';

interface ApiKeyPolicy {
  tenantId: string;
  allowedOrigins: string[];
}

interface HttpRequestLike {
  headers: Record<string, string | string[] | undefined>;
}

interface HttpResponseLike {
  setHeader(name: string, value: string): void;
}

// Catatan keamanan: CORS hanya mengatur kebijakan browser (apakah browser mengizinkan JS membaca response).
// CORS BUKAN autentikasi maupun kontrol akses API: client non-browser (curl/script) bebas mengirim header Origin
// palsu, dan API key widget yang tertanam di HTML/JS browser bersifat publik (bukan secret).
@Injectable()
export class SecurityHeadersMiddleware implements NestMiddleware {
  private readonly widgetKeys = new Map<string, ApiKeyPolicy>([
    [
      'wk_melati_live',
      {
        tenantId: 'salon-melati',
        allowedOrigins: ['https://salonmelati.co.id', 'https://widget.antrerapi.test'],
      },
    ],
  ]);

  use(req: HttpRequestLike, res: HttpResponseLike, next: () => void): void {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'");

    const rawKey = req.headers['x-api-key'];
    const apiKey = Array.isArray(rawKey) ? rawKey[0] : rawKey;
    const rawOrigin = req.headers.origin;
    const origin = Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin;

    if (apiKey) {
      const policy = this.widgetKeys.get(apiKey);
      if (!policy || !origin || !policy.allowedOrigins.includes(origin)) {
        throw new ForbiddenException({
          type: 'https://antrerapi.test/errors/origin-not-allowed',
          title: 'Forbidden',
          status: HttpStatus.FORBIDDEN,
          detail: 'Origin browser tidak terdaftar pada allowedOrigins CORS widget.',
        });
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }

    next();
  }
}
