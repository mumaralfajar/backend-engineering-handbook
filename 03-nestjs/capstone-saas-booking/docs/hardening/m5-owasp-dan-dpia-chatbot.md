# Hardening M5: OWASP API Top 10 & DPIA Ringkas Chatbot AntreRapi

## 1. Checklist OWASP API Security Top 10

| Kode | Risiko | Mitigasi Teruji di AntreRapi |
|---|---|---|
| API1 | Broken Object Level Authorization | Filter `tenantId` + PostgreSQL RLS + uji isolasi lintas tenant (`404`) |
| API2 | Broken Authentication | JWT 15m + refresh token rotation + deteksi reuse + constant-time compare |
| API3 | Broken Object Property Level Authorization | Validasi Zod strict & masking secret gateway `****1234` (`BR-40`) |
| API4 | Unrestricted Resource Consumption | Rate limit per tenant (`429`), batas 6 tool call/giliran chatbot, kuota plan |
| API5 | Broken Function Level Authorization | RBAC + ABAC (`Owner`, `Admin`, `Staff`, `Customer`) + audit akses platform admin |
| API6 | Unrestricted Access to Sensitive Business Flows | Exclusion constraint anti double-booking (`BR-10`), konfirmasi `"YA"` chatbot |
| API7 | Server-Side Request Forgery | Allowlist endpoint gateway/WhatsApp & blokir URL internal |
| API8 | Security Misconfiguration | Non-root container, helmet, CORS eksplisit per widget `allowedOrigins` |
| API9 | Improper Inventory Management | Versioning URI `/v1`, transisi `/api/legacy/*` lewat Strangler Fig + ACL |
| API10 | Unsafe Consumption of APIs | Verifikasi signature SHA-512 / HMAC-SHA256 raw body, re-query status, circuit breaker |

## 2. DPIA Ringkas: Fitur Chatbot WhatsApp & FAQ RAG (UU PDP)

- **Tujuan Pemrosesan:** Menjawab FAQ layanan tenant dan membantu booking pelanggan via WhatsApp Business Platform.
- **Minimasi Data:** `tenantId` ditentukan dari `phone_number_id` tujuan di server (tidak pernah dari output LLM). Riwayat percakapan hanya menyimpan referensi booking, bukan kredensial pembayaran.
- **Risiko & Mitigasi:**
  - **Prompt injection pada dokumen FAQ:** Teks FAQ diperlakukan sebagai data dan disaring sebelum masuk prompt.
  - **Kebocoran lintas tenant di pgvector:** Embedding FAQ disimpan di tabel ber-RLS `tenant_id` dengan filter wajib per tenant.
  - **Hak penghapusan data (UU PDP):** Embedding yang berasal dari data pribadi pelanggan ikut terhapus/dianonimkan bersama data utama.
