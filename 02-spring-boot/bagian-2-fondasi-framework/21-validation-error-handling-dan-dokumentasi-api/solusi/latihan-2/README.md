# Solusi Latihan 2 · Custom Constraint Annotation dan Cross-Field Validator

## Kenapa desain ini dipilih?

Pada `latihan-2`, aturan khusus domain perbankan (`@BranchCode` untuk prefix cabang sah serta `@ValidPeriod` yang membandingkan tanggal mulai dan berakhir pada satu record) dibuat sebagai constraint annotation Jakarta Bean Validation alih-alih pengecekan prosedural di controller. Dengan demikian, constraint dapat dipakai ulang di banyak DTO serta langsung terbaca oleh pembangkit pesan error `MethodArgumentNotValidException` dan dokumentasi OpenAPI.
