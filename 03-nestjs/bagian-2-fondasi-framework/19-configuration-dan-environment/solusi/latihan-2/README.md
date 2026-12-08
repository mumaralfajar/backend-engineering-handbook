# Penjelasan Solusi Latihan 2 — Config Namespace `registerAs` & `ConfigType`

## Kenapa pendekatan ini dipilih

Memanggil `configService.get<string>('MONTHLY_FEE_IDR')` langsung dari string di banyak service membuat konversi tipe seperti `BigInt(...)` tersebar berulang kali. Membungkusnya lewat `registerAs('tenantBilling', ...)` menghasilkan injection token unik `tenantBillingConfig.KEY` bertipe penuh `ConfigType<typeof tenantBillingConfig>` sehingga unit test pun cukup memakai `.overrideProvider(tenantBillingConfig.KEY).useValue(...)`.
