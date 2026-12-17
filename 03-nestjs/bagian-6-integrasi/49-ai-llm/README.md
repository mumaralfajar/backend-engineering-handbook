# Modul 49 — AI/LLM di NestJS

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 48 — Integrasi & Modernisasi Legacy](../48-integrasi-dan-modernisasi-legacy/README.md) · **Target:** Merancang integrasi AI di NestJS (Vercel AI SDK / LangChain.js + SSE streaming), menerapkan [RAG](../../../05-lampiran/glosarium.md#rag) dengan [Embedding](../../../05-lampiran/glosarium.md#embedding) di pgvector per tenant, membangun [Tool Calling](../../../05-lampiran/glosarium.md#tool-calling) dan [MCP](../../../05-lampiran/glosarium.md#mcp) server yang aman, serta memasang guardrails dan evaluasi.

---

## Konsep Inti, RAG dengan pgvector, & MCP Server

Untuk fitur chatbot WhatsApp dan FAQ pintar di AntreRapi, ada lima komponen utama yang perlu dipahami:

1. **Token & Embedding:** Teks FAQ dipecah menjadi potongan ±500–800 token dengan overlap ±80 token agar konteks antar-paragraf tidak terputus, lalu diubah menjadi vektor numerik (embedding).
2. **RAG dengan pgvector per Tenant:** Potongan dokumen disimpan di PostgreSQL + pgvector dalam tabel yang dilindungi Row-Level Security (RLS) per `tenant_id`. Saat pelanggan bertanya, retrieval mengambil top-k = 4 potongan dengan cosine similarity tertinggi dan menyertakan sitasi sumber. Bila tidak ada potongan di atas ambang kemiripan, chatbot wajib menjawab tidak tahu dan menawarkan eskalasi ke admin.
3. **Vercel AI SDK & Streaming SSE:** Di NestJS, `streamText` dan `embed` dari Vercel AI SDK (atau LangChain.js) memudahkan streaming respons ke dashboard melalui Server-Sent Events (SSE) sekaligus mendaftarkan skema tool dengan Zod.
4. **Tool Calling Chatbot Booking:** Chatbot AntreRapi menyediakan empat tool: `checkAvailability`, `createBooking`, `getMyBookings`, dan `cancelBooking`.
5. **MCP Server:** Model Context Protocol memungkinkan ekspos resource FAQ dan tool internal secara terstandar bagi client AI, dengan otorisasi tetap terikat ke `tenantId` di sisi server.

```mermaid
flowchart LR
    WA["Webhook WhatsApp"] --> TEN["Resolusi Tenant dari phone_number_id"]
    TEN --> GRD["Guardrail: Kuota & Prompt Injection"]
    GRD --> RAG["pgvector Top-4 + Ambang Kemiripan"]
    GRD --> TC["Tool Calling (Maks 6/Giliran)"]
    TC -->|butuh konfirmasi YA| BK["createBooking"]
    RAG --> ANS["Jawaban + Sitasi Sumber"]
```

---

## Guardrails per Tenant, Biaya, Evaluasi, & UU PDP

- **Isolasi Tenant Server-Bound:** `tenantId` **selalu** ditentukan dari nomor WhatsApp tujuan (`phone_number_id`) atau sesi terautentikasi di server—**tidak pernah** dari argumen yang dihasilkan LLM.
- **Konfirmasi Eksplisit:** Tool `createBooking` hanya boleh dieksekusi setelah pelanggan membalas konfirmasi eksplisit (misalnya `"YA"`).
- **Batas Keamanan & Biaya:** Batasi maksimal **6 tool call per giliran**, terapkan kuota percakapan per plan (Business vs Pro), tolak topik di luar layanan tenant, dan eskalasikan ke admin saat pelanggan mengetik `"admin"` atau model tidak yakin.
- **Mitigasi Prompt Injection & UU PDP:** Pemindai pola teks (`detectPromptInjectionHeuristic`) hanyalah **sinyal heuristik**, bukan proteksi andal terhadap *indirect prompt injection*. Pertahanan utamanya bersifat arsitektural: perlakukan dokumen FAQ sebagai data murni, ikat `tenantId` dari JWT di server, batasi izin tool serta kuota di server, dan wajibkan konfirmasi eksplisit `"YA"`. Bila embedding berasal dari teks yang memuat data pribadi, vektor tersebut tunduk pada RLS dan kebijakan retensi/penghapusan UU PDP.
- **Evaluasi:** Sediakan set evaluasi deterministik minimal 20 pertanyaan per tenant seed (mencakup pertanyaan valid, pertanyaan di luar topik, dan dokumen FAQ berisi percobaan prompt injection).

> [!IMPORTANT]
> **Di production:** Jangan pernah mempercayai parameter `tenantId` yang dikirim dalam payload tool call dari model LLM. Inject `tenantId` secara paksa di wrapper eksekusi tool pada sisi server.

> [!WARNING]
> **Jebakan:** Menyimpan seluruh FAQ dalam satu tabel vektor tanpa filter `tenant_id` dan RLS dapat membocorkan harga atau SOP klinik A ke pelanggan klinik B lewat similarity search.

---

## Contoh Kode & Uji Lokal

Proyek [kode/antrerapi-ai](kode/antrerapi-ai/src/ai-rag-guardrail.service.ts) menggunakan Vercel AI SDK (`ai`), tokenizer BPE `js-tiktoken` (`cl100k_base`), dan `@nestjs/jwt` dengan `MockLanguageModelV3` (stub offline):
- [ai-rag-guardrail.service.ts](kode/antrerapi-ai/src/ai-rag-guardrail.service.ts) & [ai-chatbot.controller.ts](kode/antrerapi-ai/src/ai-chatbot.controller.ts): Chunker dokumen 500–800 token BPE asli (`js-tiktoken`) dengan overlap 80 token, vector store cosine similarity berisolasi `tenantId` dari JWT, sinyal heuristik prompt injection pada FAQ, serta guardrail tool calling (`createBooking` wajib konfirmasi `"YA"`, maks 6 tool call/giliran, kuota plan dikelola di server, `generateText` Vercel AI SDK, dan eskalasi `"admin"`).

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone AntreRapi

Pada [Capstone SaaS Booking](../../capstone-saas-booking/README.md), modul ini mewujudkan Acceptance Criteria M5 untuk chatbot WhatsApp dan FAQ RAG: empat tool booking dengan tenant server-bound + konfirmasi `"YA"`, chunking FAQ 500–800 token overlap 80 token di pgvector ber-RLS top-k = 4, serta guardrail anti prompt injection dan set evaluasi minimal 20 pertanyaan.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `node --test <NamaFile>.test.ts`:

1. **Latihan 1 — FAQ Chunker:** Pecah teks FAQ panjang menjadi chunk berkapasitas 500–800 token dengan overlap 80 token. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Tenant RAG Retriever:** Hitung cosine similarity top-k = 4 khusus untuk `tenantId` aktif dengan ambang batas kemiripan dan fallback admin. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Tool Guardrail:** Batasi maksimal 6 tool call per giliran, paksa `tenantId` dari server, dan wajibkan konfirmasi `"YA"` untuk `createBooking`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Prompt Injection Eval:** Deteksi dan netralkan dokumen FAQ yang berisi instruksi berbahaya seperti `"ignore previous instructions"`. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Pipeline FAQ RAG per tenant (token BPE `js-tiktoken`), Vercel AI SDK `generateText` (stub offline), tool calling dengan otorisasi JWT & kuota server-side, serta guardrail heuristik anti prompt injection siap diintegrasikan pada [Capstone SaaS Booking M5](../../capstone-saas-booking/README.md).

---

## Referensi resmi

- [Vercel AI SDK — Introduction](https://ai-sdk.dev/docs/introduction)
- [OWASP — LLM Prompt Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html)

---

← [48 · Integrasi & modernisasi legacy](../48-integrasi-dan-modernisasi-legacy/README.md) · [Bagian VI](../README.md) · [Silabus](../../../SILABUS.md) · [50 · Multi-tenancy lanjutan](../../bagian-7-topik-khusus/50-multi-tenancy-lanjutan/README.md) →
