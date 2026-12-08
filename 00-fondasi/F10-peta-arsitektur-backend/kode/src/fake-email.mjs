// File: src/fake-email.mjs
// Server email palsu yang bisa "dimatikan" untuk mensimulasikan gangguan.
export function createFakeEmail() {
  const sent = [];
  const email = {
    sent,
    isDown: false,
    async send(to, subject) {
      if (email.isDown) throw new Error('server email tidak merespons');
      sent.push({ to, subject });
    },
  };
  return email;
}
