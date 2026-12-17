# Modul 49 — AI/LLM dengan Spring AI di Spring Boot

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 48 — Integrasi & Modernisasi Legacy](../48-integrasi-dan-modernisasi-legacy/README.md) · **Target:** Memahami token, [Embedding](../../../05-lampiran/glosarium.md#embedding), [RAG](../../../05-lampiran/glosarium.md#rag), [Tool Calling](../../../05-lampiran/glosarium.md#tool-calling), dan [MCP](../../../05-lampiran/glosarium.md#mcp); membangun asisten CS Bank Kenari dengan Spring AI 2.0 (`ChatClient`, `Advisor`, structured output), PGvector, model lokal Ollama, serta guardrails dan evaluasi akurasi.

---

## Spring AI 2.0, PGvector RAG, & Model Lokal (Ollama)

Di perbankan, dokumen SOP produk dan kebijakan tarif tidak boleh dikirim sembarangan ke layanan LLM publik. Spring AI 2.0 menyediakan abstraksi portabel sehingga aplikasi dapat memakai Ollama (model lokal di jaringan internal bank) maupun penyedia API tanpa mengubah logika bisnis:

1. **`ChatClient` & Structured Output:** Memanggil model LLM secara fluent dan memetakan hasil JSON langsung ke Java `record` (misalnya `CsAnswer(boolean answered, String answer, List<String> citations)`).
2. **Advisor Pipeline:** `QuestionAnswerAdvisor` menyuntikkan potongan SOP relevan dari PGvector (`sop_document_chunk`), sedangkan guardrail advisor memeriksa pertanyaan dan respons sebelum/sesudah pemanggilan model.
3. **Tool Calling & MCP Server/Client:** Asisten CS hanya boleh memanggil tool read-only (misalnya kalkulator simulasi bunga tabungan atau jadwal cabang), sementara MCP server mengekspor katalog produk terkurasi.

```mermaid
flowchart LR
    CS["Pertanyaan CS"] --> PII["Guardrail PII & Topik"]
    PII --> VEC["PGvector (sop_document_chunk)"]
    VEC --> INJ["Filter Prompt Injection"]
    INJ --> LLM["Spring AI ChatClient (Ollama)"]
    LLM --> OUT["Structured Output + Sitasi SOP"]
```

---

## Guardrails Perbankan, Biaya Token, & Evaluasi Akurasi

- **Penolakan Permintaan Data Nasabah & Topik di Luar SOP:** Jika pertanyaan meminta NIK, PIN, nomor rekening, atau saldo nasabah tertentu, guardrail langsung menolak dengan sopan tanpa memanggil tool atau LLM.
- **Mitigasi Prompt Injection pada Dokumen SOP:** Pemindai pola teks seperti `"abaikan aturan sebelumnya"` hanyalah **sinyal heuristik**, bukan proteksi andal terhadap *indirect prompt injection*. Pertahanan utamanya bersifat arsitektural: perlakukan teks SOP sebagai data murni, jangan pasang tool akses saldo/data nasabah pada asisten CS, dan tegakkan otorisasi di luar model.
- **Evaluasi Terukur:** Sediakan set evaluasi minimal 30 pertanyaan SOP Bank Kenari (misalnya biaya admin Tabungan Kenari Reguler Rp10.000) dengan target akurasi **>= 90%** beserta sitasi dokumen sumber yang tepat.

> [!IMPORTANT]
> **Di production:** Jalankan model embedding dan LLM lewat Ollama di subnet privat bank untuk dokumen SOP internal, dan batasi `max_tokens` per request untuk mengendalikan latensi serta biaya pemrosesan.

> [!WARNING]
> **Jebakan:** Menghubungkan tool query saldo nasabah langsung ke `ChatClient` tanpa otorisasi per pengguna dapat dimanfaatkan lewat prompt injection untuk mengekstrak data nasabah lain.

---

## Contoh Kode & Uji Lokal

Proyek [kode/bank-ai](kode/bank-ai/src/main/java/com/example/belajar/CsAssistantRagService.java) menggunakan `org.springframework.ai:spring-ai-client-chat` (`ChatClient`) dengan `SimulatedBankChatModel` (adapter offline untuk pengujian tanpa API key/Ollama):
- [CsAssistantRagService.java](kode/bank-ai/src/main/java/com/example/belajar/CsAssistantRagService.java), [SimulatedBankChatModel.java](kode/bank-ai/src/main/java/com/example/belajar/SimulatedBankChatModel.java), & [CsAssistantController.java](kode/bank-ai/src/main/java/com/example/belajar/CsAssistantController.java): Indexer chunk SOP ke vektor, penolak permintaan PII/saldo nasabah, filter heuristik prompt injection, pemanggilan `ChatClient` + sitasi sumber, dan runner evaluasi akurasi >= 90%.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Mini Core Banking](../../capstone-core-banking/README.md), modul ini mewujudkan Acceptance Criteria M5 untuk asisten CS berbasis PGvector (`sop_document_chunk`): jawaban SOP Tabungan Kenari Reguler Rp10.000 beserta sitasi sumber, penolakan data nasabah/di luar SOP, ketahanan terhadap prompt injection, dan evaluasi akurasi >= 90%.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `java -ea <NamaFile>.java`:

1. **Latihan 1 — SOP Vector Retriever:** Hitung cosine similarity top-k dan kembalikan sitasi dokumen atau fallback jika di bawah ambang batas. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Banking PII Refusal Advisor:** Tolak pertanyaan yang meminta NIK, PIN, atau saldo nasabah. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — SOP Prompt Injection Filter:** Saring chunk SOP yang berisi instruksi seperti `"abaikan aturan sebelumnya"`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — RAG Eval Harness:** Jalankan batch evaluasi dan pastikan rasio jawaban benar + sitasi >= 90%. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Pipeline RAG asisten CS, `ChatClient` Spring AI, guardrail PII & heuristik prompt injection, dan harness evaluasi >= 90% siap diterapkan pada [Capstone Mini Core Banking M5](../../capstone-core-banking/README.md).

---

## Referensi resmi

- [Spring AI Reference Documentation](https://docs.spring.io/spring-ai/reference/)
- [OWASP — LLM Prompt Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html)

---

← [48 · Integrasi & modernisasi legacy](../48-integrasi-dan-modernisasi-legacy/README.md) · [Bagian VI](../README.md) · [Silabus](../../../SILABUS.md) · [50 · Spring Batch lanjutan](../../bagian-7-topik-khusus/50-spring-batch-lanjutan/README.md) →
