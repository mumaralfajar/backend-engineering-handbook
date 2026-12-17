# Kode Capstone · Mini ERP Manufaktur (ASP.NET Core 10 · Milestone M1–M5 Final)

Implementasi lengkap **Milestone M1 sampai M5** (M1–M4 ditambah **Milestone M5**: `ErpM5IntegrasiAiService`, `ErpM5PlatformWorkflowService`, `ErpM5Endpoints`, `MiniErpM5Tests`: Coretax PJAP asinkron kode `04` + resubmit `SubmissionId`, host-to-host supplier batch, YARP Strangler Fig + rekonsiliasi WCF Surabaya tanpa overwrite, copilot ERP `BR-30` + filter prompt injection, ekstraksi invoice `BR-31` `NeedsReview` + benchmark 20 invoice >= 90%, global query filter soft delete & multi-company + temporal price, AppHost Aspire, workflow approval delegasi + eskalasi > 2 hari kerja, SSR approval PR, serta checklist OWASP API Top 10 `../docs/hardening/m5-owasp-pentest-dan-load-summary.md`) untuk [Capstone Mini ERP Manufaktur](../README.md).

## Menguji

```powershell
dotnet test .\MiniErp.slnx -c Release
pwsh -NoProfile -File .\uji.ps1
```
