# Solusi Latihan 3 · @RestControllerAdvice dan ProblemDetail RFC 9457

## Kenapa desain ini dipilih?

Pada `latihan-3`, pemetaan exception dipusatkan di satu class `@RestControllerAdvice` alih-alih blok `try/catch` per metode controller. Pendekatan ini menjaga controller bersih dari logika status kode error, menghasilkan media type `application/problem+json` via class `ProblemDetail` bawaan Spring, memakai `HttpStatusCode.valueOf(422)` tanpa enum yang sudah usang, serta memisahkan error bisnis terprediksi (`404`, `422`) dari error tak terduga (`500`) yang pesannya disanitasi.
