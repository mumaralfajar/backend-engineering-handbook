import {
  type ArgumentsHost,
  Catch,
  ConflictException,
  Controller,
  type ExceptionFilter,
  Get,
  HttpException,
  HttpStatus,
} from '@nestjs/common';

interface ReqLike {
  url: string;
}

interface ResLike {
  setHeader(name: string, value: string): unknown;
  status(code: number): ResLike;
  json(body: unknown): unknown;
}

@Catch()
export class Rfc9457Filter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<ReqLike>();
    const res = ctx.getResponse<ResLike>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const detail =
      exception instanceof HttpException
        ? exception.message
        : 'Terjadi kesalahan internal layanan.';

    res.setHeader('Content-Type', 'application/problem+json');
    res.status(status).json({
      type: `https://errors.antrerapi.id/http-${status}`,
      title: status >= 500 ? 'Kesalahan internal server' : 'Permintaan ditolak',
      status,
      detail,
      instance: req.url,
    });
  }
}

@Controller('slots')
export class SlotCheckController {
  @Get('conflict')
  triggerConflict(): never {
    throw new ConflictException('Slot 10:00 WIB sudah penuh.');
  }

  @Get('crash')
  triggerCrash(): never {
    throw new Error('PG_PASSWORD=secret_value connection failed');
  }
}
