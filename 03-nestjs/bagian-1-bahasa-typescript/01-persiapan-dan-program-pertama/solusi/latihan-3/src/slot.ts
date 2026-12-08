// File: solusi/latihan-3/src/slot.ts

export type StatusBooking = "TERKONFIRMASI" | "MENUNGGU_DP" | "DIBATALKAN";

export interface JadwalBooking {
  readonly id: string;
  readonly tenantSlug: string;
  readonly layanan: string;
  readonly mulaiUtcIso: string;
  readonly status: StatusBooking;
}
