# Solusi Latihan 4 — WhatsApp Webhook Verify

Tangani verifikasi handshake `GET` (`hub.mode`, `hub.verify_token`, `hub.challenge`) dan verifikasi signature HMAC-SHA256 `X-Hub-Signature-256` atas raw body `POST`.

```powershell
node --test .\whatsapp-webhook-verify.test.ts
```
