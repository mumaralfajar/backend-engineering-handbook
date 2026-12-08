# Solusi Latihan 2 · FluentValidation Lintas-Field dan Endpoint Filter

## Kenapa desain ini dipilih?

Pada `latihan-2`, aturan penjadwalan pengiriman furnitur (`EstimatedArrivalUtc > DispatchedAtUtc`, syarat alasan wajib saat `Priority = "URGENT"`, serta validasi angka biaya `decimal`) dipisahkan ke kelas `ShipmentValidator : AbstractValidator<CreateShipmentRequest>` alih-alih menempelkan atribut di DTO. Pemisahan ini memudahkan unit testing validator secara terisolasi tanpa server HTTP, sedangkan `IEndpointFilter` mengikat validator tersebut secara bersih pada rute Minimal APIs dengan `.DisableValidation()` agar validasi tidak berjalan ganda.
