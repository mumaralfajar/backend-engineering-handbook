# Cheat sheet CLI (dotnet, mvn, nest, docker, kubectl, git)

> **Bagian:** 05 · Lampiran · Referensi cepat perintah harian di PowerShell & Bash untuk ketiga track, Docker Compose, Kubernetes, k6, dan Git/GitHub.

← [Lampiran](README.md) · [Silabus](../SILABUS.md)

---

## 1. .NET 10 & ASP.NET Core (`dotnet`)

| Kebutuhan | Perintah |
|---|---|
| Cek versi SDK & runtime | `dotnet --info` |
| Buat solution baru (`.slnx`) & Web API | `dotnet new sln -n NamaErp --format slnx` lalu `dotnet new webapi -n Erp.Api` |
| Tambah project ke solution & reference | `dotnet sln add src/Erp.Api/Erp.Api.csproj` dan `dotnet add src/Erp.Api reference src/Erp.Domain` |
| Tambah package NuGet | `dotnet add package Npgsql.EntityFrameworkCore.PostgreSQL` |
| Build Release & jalankan semua test | `dotnet build -c Release` lalu `dotnet test -c Release` |
| Jalankan 1 test spesifik (filter nama) | `dotnet test --filter "FullyQualifiedName~IdempotencyTests"` |
| Buat & jalankan EF Core migration | `dotnet ef migrations add InitSchema` lalu `dotnet ef database update` |
| Generate SQL idempoten untuk CI/CD | `dotnet ef migrations script --idempotent -o migrate.sql` |
| Publish Native AOT (Linux x64) | `dotnet publish -c Release -r linux-x64 -p:PublishAot=true` |

---

## 2. Java 25 & Spring Boot (`./mvnw` / `mvn`)

| Kebutuhan | Perintah |
|---|---|
| Cek versi Java & Maven wrapper | `java -version` dan `./mvnw -version` |
| Compile & jalankan semua test (batch mode) | `./mvnw -B test` |
| Jalankan 1 class atau 1 method test | `./mvnw -B test -Dtest=CoreBankingM5Test#shouldRejectReplay` |
| Jalankan aplikasi dengan profile `local` | `./mvnw spring-boot:run -Dspring-boot.run.profiles=local` |
| Build JAR executable tanpa test | `./mvnw -B package -DskipTests` |
| Audit tree dependency (cek konflik versi) | `./mvnw dependency:tree -Dincludes=org.springframework.boot` |
| Jalankan Spring AOT / build OCI image | `./mvnw -B spring-boot:build-image -DskipTests` |
| Format / cek kode (Spotless jika ada) | `./mvnw spotless:check` |

---

## 3. Node.js 24, pnpm, NestJS & Prisma (`nest`, `pnpm`, `prisma`)

| Kebutuhan | Perintah |
|---|---|
| Install dependency ketat (CI/lokal) | `pnpm install --frozen-lockfile` |
| Buat project / module / service NestJS | `nest new api` lalu `nest g module booking` dan `nest g service booking` |
| Jalankan dev watch mode | `pnpm run start:dev` |
| Build, typecheck, dan test | `pnpm run build && pnpm run typecheck && pnpm test` |
| Jalankan 1 file test (Vitest / Jest) | `pnpm test -- booking.spec.ts` |
| Sinkronkan Prisma Client setelah edit schema | `pnpm exec prisma generate` |
| Buat migration dev & terapkan di production | `pnpm exec prisma migrate dev --name add_rls` dan `pnpm exec prisma migrate deploy` |
| Buka Prisma Studio untuk inspeksi data | `pnpm exec prisma studio` |

---

## 4. Docker & Infra Handbook (`infra/docker-compose.yml`)

Semua layanan pendukung di handbook ini memakai profile di [infra/docker-compose.yml](../infra/docker-compose.yml):

| Kebutuhan | Perintah |
|---|---|
| Validasi sintaks semua profile | `docker compose -f infra/docker-compose.yml --profile "*" config --quiet` |
| Nyalakan PostgreSQL & Redis saja | `docker compose -f infra/docker-compose.yml --profile postgres --profile redis up -d` |
| Nyalakan Kafka + Kafka UI + Observability | `docker compose -f infra/docker-compose.yml --profile kafka --profile observability up -d` |
| Cek log live container | `docker compose -f infra/docker-compose.yml logs -f postgres` |
| Masuk ke `psql` di container PostgreSQL | `docker exec -it handbook-postgres psql -U postgres -d handbook` |
| Hentikan & hapus volume data lokal (reset bersih) | `docker compose -f infra/docker-compose.yml --profile "*" down -v` |

---

## 5. Kubernetes (`kubectl`) & Load Test (`k6`)

| Kebutuhan | Perintah |
|---|---|
| Cek context aktif & node | `kubectl config current-context` dan `kubectl get nodes` |
| Terapkan manifest & cek rollout | `kubectl apply -f k8s/` lalu `kubectl rollout status deployment/api -n prod` |
| Lihat pod bermasalah & event terakhir | `kubectl get pods -A` dan `kubectl describe pod <nama-pod> -n <ns>` |
| Tail log container (termasuk container sebelumnya) | `kubectl logs -f deployment/api -n prod` dan `kubectl logs <pod> --previous` |
| Port-forward service ke localhost | `kubectl port-forward svc/api 8080:80 -n prod` |
| Jalankan load test k6 dengan env target | `k6 run -e TARGET_URL=http://localhost:5000 benchmark-compare.js` |

---

## 6. Git & GitHub CLI (`git`, `gh`)

| Kebutuhan | Perintah |
|---|---|
| Cek status ringkas & diff sebelum commit | `git status -sb` dan `git diff --stat` |
| Sinkronkan `main` tanpa merge commit berisik | `git pull --rebase origin main` |
| Lihat status workflow CI terbaru | `gh run list --limit 5` |
| Rerun hanya job yang gagal | `gh run rerun <run-id> --failed` |
| Lihat log kegagalan job tertentu | `gh run view <run-id> --job <job-id> --log-failed` |

> [!IMPORTANT]
> **Di production:** Jangan pernah menjalankan `prisma migrate dev`, `dotnet ef database update` langsung dari laptop ke database production, atau `kubectl delete` tanpa memeriksa context aktif (`kubectl config current-context`) terlebih dahulu.

> [!WARNING]
> **Jebakan:** Menjalankan `docker compose down -v` ketika ada data seed atau schema uji yang belum di-commit ke script migration—opsi `-v` menghapus seluruh volume database lokal secara permanen.

---

← [Lampiran](README.md) · [Silabus](../SILABUS.md)
