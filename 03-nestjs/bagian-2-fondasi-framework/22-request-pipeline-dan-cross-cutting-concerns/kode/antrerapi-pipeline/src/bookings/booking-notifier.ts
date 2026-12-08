// File: antrerapi-pipeline/src/bookings/booking-notifier.ts
import { Inject, Injectable, Logger } from '@nestjs/common';
import { outgoingHeaders } from '../context/request-context.js';

export const NOTIFICATION_SENDER = Symbol('NOTIFICATION_SENDER');

// Mewakili HTTP client ke service notifikasi.
export type NotificationSender = (path: string, headers: Record<string, string>) => Promise<void>;

// Pengirim tiruan: contoh ini tidak memanggil jaringan.
export const FAKE_SENDER: NotificationSender = async () => {};

@Injectable()
export class BookingNotifier {
  private readonly logger = new Logger(BookingNotifier.name);
  private readonly send: NotificationSender;

  constructor(@Inject(NOTIFICATION_SENDER) send: NotificationSender) {
    this.send = send;
  }

  async bookingCreated(bookingId: string): Promise<void> {
    // Tidak ada parameter requestId atau tenant: keduanya dibaca dari konteks request.
    // Booking sudah tersimpan, jadi kegagalan di sini tidak boleh menjadi 500: client akan
    // mencoba ulang dan membuat booking ganda. Pengiriman andal butuh outbox atau antrean.
    try {
      await this.send(`/notifications/bookings/${bookingId}`, outgoingHeaders());
    } catch (error) {
      this.logger.warn({ bookingId, err: error }, 'notifikasi gagal dikirim');
    }
  }
}
