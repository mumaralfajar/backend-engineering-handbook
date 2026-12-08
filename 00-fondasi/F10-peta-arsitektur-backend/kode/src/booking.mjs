// File: src/booking.mjs
// Dua cara memberi tahu pelanggan setelah booking dibuat.

// Sync: booking menunggu email. Email gagal, request ikut gagal.
export async function createBookingSync({ bookings, emailSender }, booking) {
  bookings.push(booking);
  await emailSender.send(booking.email, `Booking ${booking.id} diterima`);
  return { status: 201 };
}

// Async: booking hanya menaruh message, worker yang mengirim email.
export async function createBookingAsync({ bookings, queue }, booking) {
  bookings.push(booking);
  queue.publish({ id: `evt-${booking.id}`, bookingId: booking.id, email: booking.email });
  return { status: 201 };
}
