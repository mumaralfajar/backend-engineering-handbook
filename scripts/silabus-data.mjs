// Sumber kebenaran tunggal untuk struktur kurikulum.
// Dipakai oleh scripts/generate-kerangka.mjs untuk membuat folder, README kerangka, dan SILABUS.md.
// Ubah data di sini, lalu jalankan: node scripts/generate-kerangka.mjs

export const tracks = [
  {
    key: 'aspnet-core',
    folder: '01-aspnet-core',
    name: 'ASP.NET Core',
    lang: 'C#',
    langSlug: 'csharp',
    industri: 'Korporasi Microsoft-centric, asuransi, multifinance, manufaktur, kesehatan',
    capstone: { slug: 'capstone-erp-manufaktur', title: 'Mini ERP Manufaktur' },
  },
  {
    key: 'spring-boot',
    folder: '02-spring-boot',
    name: 'Spring Boot',
    lang: 'Java',
    langSlug: 'java',
    industri: 'Perbankan, telekomunikasi, BUMN, e-commerce skala besar',
    capstone: { slug: 'capstone-core-banking', title: 'Mini Core Banking' },
  },
  {
    key: 'nestjs',
    folder: '03-nestjs',
    name: 'NestJS',
    lang: 'TypeScript',
    langSlug: 'typescript',
    industri: 'Startup teknologi, SaaS, agensi digital, software house',
    capstone: { slug: 'capstone-saas-booking', title: 'SaaS Booking Multi-tenant' },
  },
];

// Fase penulisan per bagian (lihat RENCANA-KURIKULUM.md bagian 11).
export const bagian = [
  { no: 1, roman: 'I', slug: (t) => `bahasa-${t.langSlug}`, title: (t) => `Bahasa dari nol (${t.lang})`, fase: 2, deskripsi: 'Mengajarkan bahasa pemrograman dari nol: dari variabel sampai concurrency, testing, dan design patterns. Tidak ada asumsi pengalaman programming sebelumnya.' },
  { no: 2, roman: 'II', slug: () => 'fondasi-framework', title: () => 'Fondasi framework', fase: 3, deskripsi: 'Anatomi framework, dependency injection, configuration, REST API, validation, request pipeline, dan data access sampai transaksi & concurrency.' },
  { no: 3, roman: 'III', slug: () => 'production-ready', title: () => 'Production-ready', fase: 4, deskripsi: 'Hal-hal yang membedakan aplikasi demo dari aplikasi production: security, testing lanjutan, caching, background job, messaging, integrasi pihak ketiga, dan file.' },
  { no: 4, roman: 'IV', slug: () => 'arsitektur', title: () => 'Arsitektur', fase: 5, deskripsi: 'Gaya arsitektur, Domain-Driven Design, modular monolith, CQRS, microservices, GraphQL & real-time, serta performance.' },
  { no: 5, roman: 'V', slug: () => 'devops', title: () => 'DevOps & operasi', fase: 6, deskripsi: 'Container, CI/CD, observability, Kubernetes, dan deployment ke cloud beserta praktik operasi production.' },
  { no: 6, roman: 'VI', slug: () => 'integrasi', title: () => 'Integrasi', fase: 7, deskripsi: 'Integrasi dengan layanan khas Indonesia, sistem legacy, dan AI/LLM.' },
  { no: 7, roman: 'VII', slug: () => 'topik-khusus', title: () => 'Topik khusus track', fase: 7, deskripsi: 'Pendalaman yang khas untuk ekosistem dan industri track ini.' },
];

export const fondasi = [
  { id: 'F01', slug: 'cara-kerja-komputer-dan-program', title: 'Cara kerja komputer & program', jam: 3, scope: ['CPU, RAM, storage, dan sistem operasi', 'Bit, byte, biner, heksadesimal, encoding teks (ASCII, UTF-8)', 'Source code → machine code: compiler vs interpreter vs JIT', 'Apa itu runtime (CLR, JVM, V8) dan kenapa ketiga track memakainya', 'Process, thread, dan memory secara konseptual'] },
  { id: 'F02', slug: 'terminal-dan-lingkungan-kerja', title: 'Terminal & lingkungan kerja', jam: 3, scope: ['PowerShell dan bash: navigasi, file, pipe', 'Path absolut vs relatif, environment variable, PATH', 'Package manager OS (winget) dan version manager (nvm, SDKMAN/jdk)', 'WSL2 dan kapan memakainya', 'VS Code dan extension penting untuk ketiga track'] },
  { id: 'F03', slug: 'git-dan-github', title: 'Git & GitHub', jam: 4, scope: ['Konsep version control, staging, commit', 'Branch, merge vs rebase, resolve conflict', 'Remote, GitHub, pull request, code review', '.gitignore, .gitattributes (line ending di Windows)', 'Conventional commits, trunk-based development vs GitFlow'] },
  { id: 'F04', slug: 'cara-kerja-internet-dan-web', title: 'Cara kerja internet & web', jam: 4, scope: ['IP, DNS, TCP/UDP, port', 'HTTP request/response, method, header, cookie', 'HTTP/1.1 vs HTTP/2 vs HTTP/3', 'HTTPS, TLS, dan sertifikat', 'Client-server, reverse proxy, load balancer, CDN'] },
  { id: 'F05', slug: 'desain-rest-api', title: 'Desain REST API', jam: 5, scope: ['Resource dan desain URI', 'Semantik HTTP method: safe dan idempotent', 'Status code yang tepat dan format error (Problem Details, RFC 9457)', 'Pagination, filtering, sorting, versioning', 'Idempotency key, OpenAPI, dan tools (curl, Bruno, file .http)'] },
  { id: 'F06', slug: 'database-relasional-dan-sql', title: 'Database relasional & SQL', jam: 8, scope: ['Model relasional, ERD, normalisasi (1NF–3NF) dan denormalisasi', 'DDL dan DML, JOIN, agregasi, subquery, CTE, window function', 'Index dan membaca query plan (EXPLAIN)', 'Transaksi dan ACID, isolation level dan anomalinya', 'Praktik dengan PostgreSQL di container'] },
  { id: 'F07', slug: 'nosql-dan-caching', title: 'NoSQL & caching', jam: 4, scope: ['Jenis NoSQL: key-value, document, column-family, graph', 'CAP theorem dan eventual consistency', 'Redis dasar: struktur data, TTL', 'Pola caching: cache-aside, write-through, invalidasi', 'MongoDB dasar'] },
  { id: 'F08', slug: 'docker-dasar', title: 'Docker dasar', jam: 5, scope: ['Container vs virtual machine', 'Image, layer, registry', 'Container lifecycle, volume, bind mount, network', 'Dockerfile dasar dan Docker Compose', 'Menjalankan infrastruktur materi ini (folder infra/)'] },
  { id: 'F09', slug: 'dasar-keamanan-aplikasi-web', title: 'Dasar keamanan aplikasi web', jam: 4, scope: ['CIA triad, least privilege, defense in depth', 'Authentication vs authorization', 'Hashing vs encryption (simetris/asimetris) vs encoding', 'Session vs token, TLS', 'OWASP Top 10 edisi terbaru dan secret management'] },
  { id: 'F10', slug: 'peta-arsitektur-backend', title: 'Peta arsitektur backend', jam: 3, scope: ['Komponen sistem backend: API, database, cache, queue, storage, gateway, observability', 'Monolith vs modular monolith vs microservices', 'Komunikasi sync (REST/gRPC) vs async (messaging)', 'Skalabilitas vertikal/horizontal, stateless, 12-factor app', 'Bagaimana fondasi ini dipakai di tiga track'] },
];

// Modul 01–49: judul sama di ketiga track, cakupan berbeda per track.
// Modul 50–53: judul dan cakupan khusus per track (field perTrack).
const A = 'aspnet-core';
const S = 'spring-boot';
const N = 'nestjs';

export const modules = [
  // ── Bagian I · Bahasa dari nol ─────────────────────────────────────────
  { no: 1, bagian: 1, slug: 'persiapan-dan-program-pertama', title: 'Persiapan & program pertama', jam: 3, scope: {
    [A]: ['Install .NET 10 SDK dan IDE (VS Code + C# Dev Kit, Rider, atau Visual Studio)', 'Cara kerja .NET: source → IL → CLR → JIT', 'dotnet CLI: new, build, run', 'Top-level statements vs method Main, struktur .csproj', 'File-based app (dotnet run app.cs)', 'Debugging dasar'],
    [S]: ['Install JDK 25 (Temurin) dan IntelliJ IDEA / VS Code', 'JDK vs JRE vs JVM', 'Source → bytecode → JVM → JIT (HotSpot)', 'javac dan java, menjalankan file sumber langsung (java Hello.java), JShell', 'Compact source files dan instance main method (Java 25)', 'Debugging dasar'],
    [N]: ['Install Node.js 26 LTS (via nvm) dan VS Code', 'JavaScript vs TypeScript', 'V8, JIT, dan runtime Node.js; REPL', 'TypeScript compiler (tsc) dan tsconfig dasar', 'Menjalankan file .ts langsung dengan type stripping Node', 'Debugging di VS Code'],
  } },
  { no: 2, bagian: 1, slug: 'variabel-tipe-data-dan-operator', title: 'Variabel, tipe data & operator', jam: 4, scope: {
    [A]: ['Variabel dan konstanta (const, readonly)', 'Tipe bawaan: int, long, double, decimal, bool, char, string', 'Value type vs reference type, stack vs heap', 'var dan type inference', 'Konversi implicit/explicit, Parse/TryParse', 'Operator aritmetika, perbandingan, logika, null-coalescing', 'Console input/output dan string interpolation'],
    [S]: ['Variabel dan final', 'Delapan tipe primitif dan wrapper class (autoboxing)', 'Reference type, stack vs heap', 'var dan type inference', 'Casting dan parsing (Integer.parseInt)', 'Operator', 'Scanner, System.out.printf, text block'],
    [N]: ['let dan const (dan kenapa menghindari var)', 'Tipe primitif JavaScript dan anotasi tipe TypeScript', 'Type inference', 'any vs unknown vs never', 'Operator, === vs ==, optional chaining, nullish coalescing', 'Template literal', 'Input/output di Node (process.argv, readline)'],
  } },
  { no: 3, bagian: 1, slug: 'control-flow', title: 'Control flow', jam: 3, scope: {
    [A]: ['if/else dan ternary', 'switch statement dan switch expression', 'for, foreach, while, do-while', 'break dan continue', 'Guard clause'],
    [S]: ['if/else dan ternary', 'switch klasik vs switch expression (->, yield)', 'for, enhanced for, while, do-while', 'break berlabel', 'Guard clause'],
    [N]: ['if/else dan ternary', 'switch', 'Truthy dan falsy', 'for, for...of vs for...in, while', 'break dan continue', 'Guard clause'],
  } },
  { no: 4, bagian: 1, slug: 'method-dan-function', title: 'Method & function', jam: 4, scope: {
    [A]: ['Deklarasi method, parameter, return value', 'Optional dan named parameter, params', 'ref, out, in', 'Overloading dan expression-bodied member', 'Local function, rekursi, scope'],
    [S]: ['Method dan return type', 'Pass-by-value (termasuk untuk reference)', 'Overloading dan varargs', 'static vs instance', 'Rekursi dan scope'],
    [N]: ['Function declaration vs expression vs arrow function', 'Parameter default, optional, rest', 'Tipe parameter dan return, overload signature', 'Closure, lexical scope, hoisting', 'this di function biasa vs arrow function', 'Rekursi'],
  } },
  { no: 5, bagian: 1, slug: 'collections-dan-struktur-data', title: 'Collections & struktur data', jam: 5, scope: {
    [A]: ['Array dan multidimensional array', 'List<T>, Dictionary<TKey,TValue>, HashSet<T>, Queue<T>, Stack<T>, LinkedList<T>', 'IEnumerable<T> vs ICollection<T> vs IList<T>', 'Immutable dan frozen collections', 'Pengantar Big-O dan memilih collection yang tepat'],
    [S]: ['Array', 'Collections Framework: List (ArrayList, LinkedList), Set (HashSet, TreeSet), Map (HashMap, TreeMap, LinkedHashMap), Deque', 'Sequenced Collections', 'Immutable collection (List.of)', 'equals dan hashCode', 'Pengantar Big-O'],
    [N]: ['Array dan method dasarnya', 'Tuple', 'Object sebagai dictionary vs Map, Set, WeakMap', 'Record<K, V>', 'Immutability: readonly array, as const', 'Pengantar Big-O'],
  } },
  { no: 6, bagian: 1, slug: 'string-tanggal-waktu-angka-dan-uang', title: 'String, tanggal-waktu, angka & uang', jam: 5, scope: {
    [A]: ['String immutability, StringBuilder, formatting dan culture id-ID', 'decimal untuk uang (kenapa bukan double) dan MidpointRounding', 'DateTime vs DateTimeOffset, DateOnly/TimeOnly', 'TimeZoneInfo untuk WIB/WITA/WIT', 'TimeProvider untuk testability', 'Regex dasar'],
    [S]: ['String immutability, StringBuilder, String.format dan Locale', 'BigDecimal untuk uang: scale dan RoundingMode', 'java.time: LocalDate, LocalDateTime, Instant, ZonedDateTime', 'ZoneId.of("Asia/Jakarta") dan Clock untuk testability', 'Regex dasar'],
    [N]: ['String dan method-nya', 'Intl.NumberFormat dan Intl.DateTimeFormat dengan locale id-ID', 'Jebakan floating-point (0.1 + 0.2)', 'Uang dalam minor unit, bigint, atau library desimal', 'Date dan masalahnya, Temporal API, date-fns, zona waktu', 'Regex dasar'],
  } },
  { no: 7, bagian: 1, slug: 'oop-class-object-dan-encapsulation', title: 'OOP 1: class, object & encapsulation', jam: 4, scope: {
    [A]: ['Class vs object', 'Field dan property (auto-property, init, required)', 'Constructor dan primary constructor', 'Access modifier dan static member', 'struct vs class, pengantar record', 'Object initializer'],
    [S]: ['Class dan object', 'Field, constructor, this', 'Access modifier dan package', 'Getter/setter dan encapsulation', 'static dan record', 'Object lifecycle dan pengantar garbage collection'],
    [N]: ['Class, constructor, field', 'Access modifier (public/private/protected) dan #private', 'Parameter properties', 'Getter/setter dan static', 'interface vs type alias', 'Object literal vs class'],
  } },
  { no: 8, bagian: 1, slug: 'oop-inheritance-polymorphism-dan-interface', title: 'OOP 2: inheritance, polymorphism & interface', jam: 4, scope: {
    [A]: ['Inheritance dan base', 'virtual, override, sealed', 'Abstract class', 'Interface dan default interface method', 'Polymorphism dan composition over inheritance', 'Method dari object: Equals, GetHashCode, ToString'],
    [S]: ['extends dan super', 'Method overriding dan @Override', 'Abstract class', 'Interface (default dan static method)', 'Sealed class/interface', 'Polymorphism, composition over inheritance, method dari Object'],
    [N]: ['extends dan super', 'Method overriding', 'Abstract class dan implements', 'Structural typing (duck typing)', 'Polymorphism dan mixin', 'Composition over inheritance'],
  } },
  { no: 9, bagian: 1, slug: 'error-handling', title: 'Error handling', jam: 4, scope: {
    [A]: ['Hierarki exception', 'try/catch/finally dan exception filter (when)', 'throw vs throw ex', 'Custom exception', 'using, IDisposable, IAsyncDisposable', 'Kapan exception vs Result pattern'],
    [S]: ['Hierarki Throwable', 'Checked vs unchecked exception', 'try/catch/finally dan multi-catch', 'try-with-resources dan AutoCloseable', 'Custom exception dan cause chaining', 'Kapan exception vs Result pattern'],
    [N]: ['Error dan subclass-nya', 'try/catch/finally', 'Custom error class dan cause', 'Error di Promise dan async (unhandled rejection)', 'Result/Either pattern', 'using declaration (explicit resource management)'],
  } },
  { no: 10, bagian: 1, slug: 'generics-dan-null-safety', title: 'Generics & null safety', jam: 5, scope: {
    [A]: ['Generic class, method, interface', 'Constraint (where)', 'Covariance dan contravariance (in/out)', 'Nullable value type (int?)', 'Nullable reference types dan warning-nya', 'Null-forgiving operator dan pola null-safe'],
    [S]: ['Generic class dan method', 'Bounded type dan wildcard (PECS)', 'Type erasure', 'null dan NullPointerException', 'Optional (dan kapan tidak memakainya)', 'JSpecify (@Nullable, @NullMarked) di Spring Framework 7'],
    [N]: ['Generic function, class, interface', 'Constraint (extends)', 'strictNullChecks', 'Union, intersection, type narrowing', 'Utility types (Partial, Pick, Omit, Record), keyof, typeof', 'Pengantar mapped type dan conditional type'],
  } },
  { no: 11, bagian: 1, slug: 'functional-programming-dan-immutability', title: 'Functional programming & immutability', jam: 5, scope: {
    [A]: ['Delegate, Func, Action', 'Lambda', 'LINQ (method syntax dan query syntax), deferred execution', 'Extension method', 'record dan with expression', 'Immutability'],
    [S]: ['Lambda dan functional interface (Function, Predicate, Supplier, Consumer)', 'Method reference', 'Stream API: map, filter, reduce, collect, Collectors', 'Lazy evaluation dan Stream Gatherers', 'record dan immutability'],
    [N]: ['Function sebagai first-class citizen', 'Higher-order function', 'map, filter, reduce', 'Immutability: spread, Object.freeze, readonly', 'Pure function', 'Pengantar currying dan composition'],
  } },
  { no: 12, bagian: 1, slug: 'pattern-matching-dan-fitur-modern', title: 'Pattern matching & fitur modern', jam: 4, scope: {
    [A]: ['Type, property, relational, dan list pattern', 'Switch expression', 'Collection expression dan required member', 'Extension members (C# 14)', 'Raw string literal', 'Sorotan fitur C# terbaru'],
    [S]: ['Pattern matching instanceof', 'Record pattern', 'Pattern matching for switch dengan sealed hierarchy (data-oriented programming)', 'Unnamed variable _', 'Primitive pattern (preview)', 'Sorotan fitur Java 21–25'],
    [N]: ['Discriminated union dan exhaustive check dengan never', 'Type guard dan assertion function', 'satisfies', 'Template literal type', 'Decorator: experimental vs standar TC39 (fondasi NestJS)'],
  } },
  { no: 13, bagian: 1, slug: 'asynchronous-dan-concurrency', title: 'Asynchronous & concurrency', jam: 6, scope: {
    [A]: ['Thread dan thread pool', 'Task/Task<T>, async/await', 'CancellationToken, Task.WhenAll/WhenAny', 'Deadlock dan ConfigureAwait', 'Thread safety: lock, Interlocked, concurrent collections', 'Channel<T> dan IAsyncEnumerable<T>'],
    [S]: ['Thread dan Runnable', 'ExecutorService, Future, CompletableFuture', 'Virtual threads (Project Loom) dan pinning', 'Sinkronisasi: synchronized, ReentrantLock, atomic, concurrent collections', 'Structured concurrency (preview) dan scoped values'],
    [N]: ['Single-threaded dan event loop: call stack, task queue, microtask', 'Callback dan callback hell', 'Promise: then, all, allSettled, race', 'async/await dan error handling', 'AbortController', 'Worker threads untuk beban CPU-bound'],
  } },
  { no: 14, bagian: 1, slug: 'package-build-tool-dan-struktur-project', title: 'Package, build tool & struktur project', jam: 4, scope: {
    [A]: ['Solution (.slnx) dan project (.csproj), project reference', 'NuGet dan versioning', 'Central Package Management (Directory.Packages.props) dan Directory.Build.props', 'Konfigurasi build (Debug/Release) dan dotnet publish', 'Konvensi struktur folder (src/, tests/)'],
    [S]: ['Maven: pom.xml, koordinat, dependency scope', 'Lifecycle dan plugin, multi-module, Maven Wrapper', 'Gradle (Kotlin DSL) sebagai pembanding', 'JAR, classpath, pengantar module system (JPMS)', 'Konvensi src/main/java'],
    [N]: ['package.json, scripts, semver, lockfile', 'npm vs pnpm', 'ESM vs CommonJS', 'tsconfig.json: target, module, strict', 'Linting dan formatting', 'Struktur folder dan pengantar pnpm workspace'],
  } },
  { no: 15, bagian: 1, slug: 'unit-testing-dan-tdd-dasar', title: 'Unit testing & TDD dasar', jam: 4, scope: {
    [A]: ['Kenapa testing dan piramida test', 'xUnit: [Fact] dan [Theory]', 'Pola Arrange-Act-Assert', 'Test double (stub, mock, fake) dengan NSubstitute', 'Siklus TDD red-green-refactor', 'Code coverage'],
    [S]: ['Kenapa testing dan piramida test', 'JUnit Jupiter: @Test dan @ParameterizedTest', 'Pola Arrange-Act-Assert dan AssertJ', 'Mockito', 'Siklus TDD red-green-refactor', 'Code coverage (JaCoCo)'],
    [N]: ['Kenapa testing dan piramida test', 'Vitest: describe, it, expect', 'Pola Arrange-Act-Assert', 'Mocking (vi.fn, vi.mock)', 'Siklus TDD red-green-refactor', 'Code coverage'],
  } },
  { no: 16, bagian: 1, slug: 'clean-code-solid-dan-design-patterns', title: 'Clean code, SOLID & design patterns', jam: 5, scope: {
    [A]: ['Penamaan dan function kecil, DRY/KISS/YAGNI', 'SOLID dengan contoh C#', 'Pola creational: Factory, Builder, Singleton (dan kenapa harus hati-hati)', 'Pola structural: Adapter, Decorator, Facade', 'Pola behavioral: Strategy, Observer, Template Method, Chain of Responsibility', 'Pola yang muncul di ASP.NET Core (Options, middleware sebagai Chain of Responsibility)'],
    [S]: ['Penamaan dan method kecil, DRY/KISS/YAGNI', 'SOLID dengan contoh Java', 'Pola creational, structural, dan behavioral', 'Pola yang dipakai Spring sendiri (Template Method di JdbcTemplate, Proxy di AOP)', 'Refactoring dasar'],
    [N]: ['Penamaan dan function kecil, DRY/KISS/YAGNI', 'SOLID dengan contoh TypeScript', 'Pola creational, structural, dan behavioral', 'Pola yang dipakai NestJS (Decorator, Module, Strategy di Passport)', 'Refactoring dasar'],
  } },

  // ── Bagian II · Fondasi framework ──────────────────────────────────────
  { no: 17, bagian: 2, slug: 'mengenal-framework-dan-anatomi-project', title: 'Mengenal framework & anatomi project', jam: 3, scope: {
    [A]: ['Sejarah singkat: .NET Framework → .NET Core → .NET', 'dotnet new webapi dan struktur project', 'Program.cs, WebApplication builder, generic host', 'Kestrel dan reverse proxy', 'Request pipeline dan environment (Development/Production)', 'Hot reload'],
    [S]: ['Spring Framework vs Spring Boot', 'Spring Initializr dan struktur project', 'Auto-configuration dan starter', '@SpringBootApplication dan embedded Tomcat', 'DevTools', 'Package-by-feature vs package-by-layer'],
    [N]: ['Filosofi NestJS (opinionated, terinspirasi Angular)', 'Nest CLI: nest new, nest generate', 'main.ts dan bootstrap', 'Module, controller, provider', 'Platform Express vs Fastify', 'ESM vs CommonJS di NestJS 12'],
  } },
  { no: 18, bagian: 2, slug: 'dependency-injection-dan-ioc', title: 'Dependency Injection & IoC', jam: 5, scope: {
    [A]: ['Konsep IoC dan DI', 'IServiceCollection dan lifetime Singleton/Scoped/Transient', 'Captive dependency dan scope validation', 'Keyed services dan factory registration', 'Anti-pattern service locator', 'Konvensi extension method AddXxx()'],
    [S]: ['IoC container dan ApplicationContext', 'Component scanning: @Component, @Service, @Repository', '@Configuration dan @Bean', 'Constructor injection (kenapa bukan field injection)', 'Bean scope, @Qualifier, @Primary', '@Profile, conditional bean, bean lifecycle'],
    [N]: ['Provider dan @Injectable', 'Module: imports, exports, providers', 'Custom provider: useClass, useValue, useFactory, useExisting', 'Injection token', 'Scope DEFAULT/REQUEST/TRANSIENT dan dampaknya', 'Dynamic module (forRoot/forRootAsync), circular dependency dan forwardRef'],
  } },
  { no: 19, bagian: 2, slug: 'configuration-dan-environment', title: 'Configuration & environment', jam: 4, scope: {
    [A]: ['Configuration provider: appsettings.json, environment variable, command line', 'appsettings.{Environment}.json', 'Options pattern (IOptions, IOptionsSnapshot, IOptionsMonitor) dan validasi saat startup', 'User Secrets', 'Konvensi 12-factor'],
    [S]: ['application.yml/.properties', 'Profiles', 'Urutan prioritas property dan externalized config', '@ConfigurationProperties dengan validasi; @Value dan keterbatasannya', 'Secrets: environment variable, pengantar Vault'],
    [N]: ['@nestjs/config, .env, ConfigService', 'Validasi environment dengan Standard Schema (Zod)', 'Config namespace dan typed config', 'Konfigurasi per environment'],
  } },
  { no: 20, bagian: 2, slug: 'rest-api-routing-dto-pagination-dan-versioning', title: 'REST API: routing, DTO, pagination & versioning', jam: 5, scope: {
    [A]: ['Controllers vs Minimal APIs (kapan memilih)', 'Routing, route constraint, route groups', 'Model binding ([FromBody], [FromQuery], ...)', 'DTO dan mapping manual, System.Text.Json, TypedResults', 'Pagination (offset vs cursor), filtering, sorting', 'API versioning (Asp.Versioning)'],
    [S]: ['@RestController, @GetMapping dkk, @PathVariable, @RequestParam, @RequestBody', 'ResponseEntity', 'DTO dengan record dan mapping (manual/MapStruct)', 'Jackson 3 dan konvensi JSON', 'Pagination (Pageable, offset vs cursor)', 'API versioning bawaan Spring Framework 7'],
    [N]: ['@Controller, @Get dkk, @Param, @Query, @Body', 'DTO, serialization, response shaping', 'Status code dan header', 'Pagination (offset vs cursor), filtering, sorting', 'Versioning (URI, header, media type)'],
  } },
  { no: 21, bagian: 2, slug: 'validation-error-handling-dan-dokumentasi-api', title: 'Validation, error handling & dokumentasi API', jam: 5, scope: {
    [A]: ['Validasi bawaan Minimal APIs (.NET 10) dan DataAnnotations', 'FluentValidation', 'ProblemDetails (RFC 9457) dan IExceptionHandler', 'Status code yang konsisten', 'OpenAPI bawaan (Microsoft.AspNetCore.OpenApi) dan Scalar UI'],
    [S]: ['Jakarta Bean Validation (@Valid, constraint custom)', '@RestControllerAdvice dan @ExceptionHandler', 'ProblemDetail (RFC 9457)', 'springdoc-openapi dan Swagger UI'],
    [N]: ['Validasi dengan Standard Schema (Zod) di NestJS 12', 'ValidationPipe dan class-validator (codebase lama)', 'Exception filter global dan format error konsisten (RFC 9457)', '@nestjs/swagger'],
  } },
  { no: 22, bagian: 2, slug: 'request-pipeline-dan-cross-cutting-concerns', title: 'Request pipeline & cross-cutting concerns', jam: 5, scope: {
    [A]: ['Middleware (urutan itu penting) dan custom middleware', 'Endpoint filter dan action filter', 'Structured logging dengan ILogger + Serilog', 'Correlation ID', 'Request/response logging yang aman', 'CORS dasar'],
    [S]: ['Servlet filter vs HandlerInterceptor vs AOP (@Aspect)', 'Urutan eksekusi', 'SLF4J + Logback dan structured logging (JSON) bawaan Spring Boot', 'MDC dan correlation ID', 'CORS dasar'],
    [N]: ['Lifecycle request: middleware → guard → interceptor → pipe → handler → interceptor → exception filter', 'Custom decorator', 'Logging dengan Pino (nestjs-pino)', 'Correlation ID dengan AsyncLocalStorage', 'CORS dasar'],
  } },
  { no: 23, bagian: 2, slug: 'data-access-orm-dan-migrations', title: 'Data access 1: ORM & migrations', jam: 6, scope: {
    [A]: ['Konsep ORM dan trade-off-nya', 'EF Core: DbContext dan entity', 'Konfigurasi: convention, data annotation, Fluent API', 'CRUD dan change tracking', 'Migrations (dotnet ef) dan seeding', 'Koneksi ke SQL Server di container'],
    [S]: ['JPA vs Hibernate vs Spring Data JPA', '@Entity, @Id, generation strategy', 'JpaRepository, derived query, @Query', 'Persistence context dan entity state', 'Flyway migrations', 'Koneksi ke PostgreSQL di container'],
    [N]: ['Prisma: schema.prisma, Prisma Client, CRUD', 'prisma migrate dan seeding', 'Integrasi Prisma di NestJS (PrismaService)', 'TypeORM sebagai pembanding: entity, repository, migration', 'Koneksi ke PostgreSQL di container'],
  } },
  { no: 24, bagian: 2, slug: 'data-access-relasi-dan-performa-query', title: 'Data access 2: relasi & performa query', jam: 6, scope: {
    [A]: ['Relasi one-to-many, many-to-many, owned type', 'Eager (Include), explicit, dan lazy loading beserta bahayanya', 'N+1 dan projection ke DTO (Select)', 'AsNoTracking dan split query', 'Raw SQL dan Dapper untuk reporting', 'Index dan membaca execution plan'],
    [S]: ['@OneToMany, @ManyToOne, @ManyToMany', 'Fetch type LAZY/EAGER', 'N+1 dan solusinya: fetch join, @EntityGraph, batch size', 'Projection (interface/record DTO)', 'JdbcClient untuk query kompleks', 'Index dan EXPLAIN ANALYZE'],
    [N]: ['Relasi di Prisma', 'include vs select', 'N+1 dan solusinya', 'Pagination yang efisien', 'TypedSQL dan $queryRaw (dan bahaya SQL injection)', 'Index dan EXPLAIN ANALYZE'],
  } },
  { no: 25, bagian: 2, slug: 'data-access-transaksi-concurrency-dan-idempotency', title: 'Data access 3: transaksi, concurrency & idempotency', jam: 6, scope: {
    [A]: ['Transaksi implicit (SaveChanges) dan explicit', 'Isolation level di SQL Server, termasuk READ COMMITTED SNAPSHOT', 'Optimistic concurrency dengan rowversion', 'Pessimistic lock (UPDLOCK)', 'Deadlock dan retry (execution strategy)', 'Idempotency key untuk API'],
    [S]: ['@Transactional: propagation, isolation, rollback rule, jebakan self-invocation', 'Optimistic locking dengan @Version', 'Pessimistic lock (SELECT ... FOR UPDATE, @Lock)', 'Deadlock dan retry', 'Idempotency key', 'Studi kasus: transfer saldo yang aman'],
    [N]: ['Interactive transaction ($transaction) dan isolation level', 'Optimistic locking dengan kolom version', 'SELECT ... FOR UPDATE dan advisory lock PostgreSQL', 'Idempotency key', 'Studi kasus: mencegah double-booking'],
  } },

  // ── Bagian III · Production-ready ──────────────────────────────────────
  { no: 26, bagian: 3, slug: 'authentication', title: 'Authentication', jam: 7, scope: {
    [A]: ['Password hashing', 'Cookie vs token', 'ASP.NET Core Identity dan Identity API endpoints', 'JWT bearer: struktur, signing, validasi', 'Refresh token dan rotasi', 'OIDC dengan Microsoft Entra ID dan Keycloak, pengantar MFA'],
    [S]: ['Arsitektur Spring Security: SecurityFilterChain, AuthenticationManager', 'PasswordEncoder', 'Form login vs stateless JWT', 'OAuth2 Resource Server dengan Keycloak', 'OAuth2 Client', 'Pengantar Spring Authorization Server dan MFA'],
    [N]: ['Password hashing (Argon2/bcrypt)', 'Passport strategy (local, JWT)', 'Access token dan refresh token rotation', 'Guard autentikasi global dan @Public()', 'OAuth2 social login', 'Integrasi Keycloak (OIDC)'],
  } },
  { no: 27, bagian: 3, slug: 'authorization', title: 'Authorization', jam: 5, scope: {
    [A]: ['Role-based dan claims-based', 'Policy-based dan IAuthorizationHandler', 'Resource-based authorization', 'Permission granular', 'Otorisasi multi-company (data scoping)'],
    [S]: ['authorizeHttpRequests', 'Method security (@PreAuthorize, SpEL)', 'Permission evaluator', 'Maker-checker (dual control) untuk transaksi bank', 'Data-level authorization'],
    [N]: ['Guard dan metadata (@Roles())', 'RBAC', 'ABAC dengan CASL', 'Otorisasi per tenant', 'Policy terpusat'],
  } },
  { no: 28, bagian: 3, slug: 'security-hardening-dan-kepatuhan', title: 'Security hardening & kepatuhan', jam: 6, scope: {
    [A]: ['OWASP API Security Top 10', 'HTTPS dan HSTS, CORS, antiforgery', 'Rate limiting bawaan (AddRateLimiter) dan security header', 'Data Protection API dan secret management (Key Vault)', 'Audit trail', 'UU PDP (UU 27/2022): data pribadi, retensi, hak subjek data'],
    [S]: ['OWASP API Security Top 10', 'CORS dan CSRF di Spring Security', 'Rate limiting (Bucket4j)', 'Enkripsi kolom sensitif (NIK, nomor rekening) dan key management', 'Masking data di log, audit trail (Spring Data Auditing, Envers)', 'UU PDP dan ketentuan OJK terkait keamanan informasi'],
    [N]: ['OWASP API Security Top 10', 'helmet dan CORS', '@nestjs/throttler dan rate limit per tenant', 'Validasi input dan mass assignment', 'Secret management dan audit trail', 'UU PDP'],
  } },
  { no: 29, bagian: 3, slug: 'testing-lanjutan', title: 'Testing lanjutan', jam: 7, scope: {
    [A]: ['Integration test dengan WebApplicationFactory', 'Testcontainers (SQL Server, Redis)', 'Test data builder', 'Contract test', 'Architecture test (NetArchTest/ArchUnitNET)', 'Mutation testing (Stryker.NET) dan snapshot testing (Verify)'],
    [S]: ['@SpringBootTest dan test slices (@WebMvcTest, @DataJpaTest)', 'Testcontainers dan @ServiceConnection', 'MockMvc dan RestTestClient', 'Spring Cloud Contract', 'ArchUnit', 'Mutation testing (PIT)'],
    [N]: ['Test.createTestingModule dan override provider', 'E2E dengan Supertest', 'Testcontainers (PostgreSQL, Redis)', 'Contract test (Pact)', 'Test isolasi multi-tenant'],
  } },
  { no: 30, bagian: 3, slug: 'caching', title: 'Caching', jam: 5, scope: {
    [A]: ['IMemoryCache', 'HybridCache (L1 + L2, stampede protection)', 'Redis sebagai distributed cache', 'Output caching dan response caching', 'ETag dan conditional request', 'Invalidasi'],
    [S]: ['Spring Cache abstraction (@Cacheable, @CacheEvict)', 'Caffeine (lokal) dan Redis (terdistribusi)', 'TTL dan serialization', 'Cache stampede', 'Apa yang tidak boleh di-cache di sistem keuangan'],
    [N]: ['@nestjs/cache-manager dan Redis', 'Cache interceptor', 'Cache key per tenant', 'Invalidasi', 'ETag'],
  } },
  { no: 31, bagian: 3, slug: 'background-jobs-dan-scheduling', title: 'Background jobs & scheduling', jam: 5, scope: {
    [A]: ['BackgroundService dan IHostedService', 'Scoped service di background', 'Hangfire: fire-and-forget, delayed, recurring, dashboard', 'Quartz.NET', 'Graceful shutdown'],
    [S]: ['@Async dan executor (virtual threads)', '@Scheduled dan cron', 'ShedLock untuk cluster', 'Pengantar Spring Batch: job, step, chunk', 'Graceful shutdown'],
    [N]: ['@nestjs/schedule: cron, interval, timeout', 'BullMQ via @nestjs/bullmq: queue, worker, delayed job', 'Retry, backoff, concurrency', 'Bull Board', 'Graceful shutdown'],
  } },
  { no: 32, bagian: 3, slug: 'messaging-dan-event-driven', title: 'Messaging & event-driven', jam: 8, scope: {
    [A]: ['Queue vs pub/sub', 'RabbitMQ (exchange, queue, binding) dengan client resmi', 'Azure Service Bus: queue, topic, session', 'Outbox pattern dan idempotent consumer', 'Retry dan dead-letter queue', 'Catatan library: MassTransit, Wolverine'],
    [S]: ['Kafka: topic, partition, offset, consumer group, ordering', 'Spring for Apache Kafka', 'Exactly-once semantics dan transaksi Kafka', 'RabbitMQ dengan Spring AMQP', 'Outbox pattern dan Debezium CDC', 'DLQ, retry topic, pengantar Schema Registry'],
    [N]: ['Event emitter internal (@nestjs/event-emitter)', 'Nest microservices transport (NATS, RabbitMQ)', 'Message pattern vs event pattern', 'Outbox pattern dan idempotent consumer', 'Dead-letter queue'],
  } },
  { no: 33, bagian: 3, slug: 'http-client-integrasi-pihak-ketiga-dan-resilience', title: 'HTTP client, integrasi pihak ketiga & resilience', jam: 6, scope: {
    [A]: ['IHttpClientFactory dan typed client', 'Refit', 'Resilience pipeline (Microsoft.Extensions.Http.Resilience): retry, circuit breaker, timeout, hedging', 'Menerima webhook dan verifikasi signature', 'Idempotency'],
    [S]: ['RestClient', 'HTTP Interface client (@HttpExchange)', 'RestTemplate (deprecated, untuk codebase lama)', 'Resilience4j serta @Retryable/@ConcurrencyLimit di Spring Framework 7', 'Webhook dan verifikasi signature'],
    [N]: ['fetch bawaan Node dan @nestjs/axios', 'Timeout, retry, circuit breaker dengan cockatiel', 'Menerima webhook: raw body, verifikasi signature, idempotency'],
  } },
  { no: 34, bagian: 3, slug: 'file-dokumen-dan-notifikasi', title: 'File, dokumen & notifikasi', jam: 5, scope: {
    [A]: ['Upload/download: streaming, batas ukuran, validasi tipe', 'Azure Blob Storage (Azurite untuk lokal)', 'Generate Excel (ClosedXML) dan PDF (perhatikan lisensi library)', 'Email (MailKit + Mailpit lokal) dan template email'],
    [S]: ['Upload multipart dan streaming', 'Object storage S3 (SeaweedFS untuk lokal)', 'Generate PDF (JasperReports/OpenPDF) untuk e-statement', 'Email (JavaMailSender + Mailpit)', 'Pengantar SMS dan push notification'],
    [N]: ['Upload (multer/streaming) dan validasi', 'Object storage S3-compatible/GCS (SeaweedFS untuk lokal)', 'Signed URL', 'Email (Nodemailer + Mailpit)', 'Pengantar WhatsApp'],
  } },

  // ── Bagian IV · Arsitektur ─────────────────────────────────────────────
  { no: 35, bagian: 4, slug: 'arsitektur-aplikasi', title: 'Arsitektur aplikasi: Layered, Clean, Hexagonal & Vertical Slice', jam: 7, scope: {
    [A]: ['Layered architecture dan masalahnya', 'Clean Architecture dan dependency rule', 'Hexagonal (ports & adapters)', 'Vertical Slice', 'Solusi multi-project dan aturan referensi antar-project', 'Kapan memakai yang mana'],
    [S]: ['Layered architecture dan masalahnya', 'Clean Architecture dan dependency rule', 'Hexagonal (ports & adapters)', 'Vertical Slice', 'Package-by-feature dan ArchUnit untuk menjaga aturan', 'Kapan memakai yang mana'],
    [N]: ['Layered architecture dan masalahnya', 'Clean Architecture dan dependency rule', 'Hexagonal (ports & adapters)', 'Vertical Slice', 'Module per feature dan batas layer di NestJS', 'Kapan memakai yang mana'],
  } },
  { no: 36, bagian: 4, slug: 'domain-driven-design', title: 'Domain-Driven Design', jam: 8, scope: {
    [A]: ['Strategic DDD: ubiquitous language, bounded context, context map', 'Tactical DDD: entity, value object, aggregate dan invariant, domain service, domain event, repository', 'Anemic vs rich domain model', 'EF Core owned type dan value converter untuk value object', 'Contoh domain ERP: item, BOM, stok'],
    [S]: ['Strategic DDD: ubiquitous language, bounded context, context map', 'Tactical DDD: entity, value object, aggregate dan invariant, domain service, domain event, repository', 'Anemic vs rich domain model', 'Aggregate Account dan Ledger', 'jMolecules (opsional)'],
    [N]: ['Strategic DDD: ubiquitous language, bounded context, context map', 'Tactical DDD: entity, value object, aggregate dan invariant, domain service, domain event, repository', 'Anemic vs rich domain model', 'Aggregate Booking dan Tenant dalam TypeScript'],
  } },
  { no: 37, bagian: 4, slug: 'modular-monolith', title: 'Modular monolith', jam: 7, scope: {
    [A]: ['Modul per bounded context sebagai project terpisah', 'Public contract vs internal', 'Komunikasi antarmodul (in-process event)', 'Database per modul (schema)', 'Test batas modul'],
    [S]: ['Spring Modulith: struktur modul', 'ApplicationModules.verify()', 'Event publication registry', 'Dokumentasi modul otomatis', 'Test per modul'],
    [N]: ['Nest module sebagai batas modul', 'Public API modul', 'dependency-cruiser untuk menegakkan aturan', 'Event antarmodul'],
  } },
  { no: 38, bagian: 4, slug: 'cqrs-dan-event-sourcing', title: 'CQRS & event sourcing', jam: 7, scope: {
    [A]: ['Command vs query, read model', 'CQRS dengan handler sendiri (dan catatan lisensi MediatR)', 'Event sourcing: event store, projection, snapshot', 'Kapan TIDAK memakainya'],
    [S]: ['Command vs query, read model', 'CQRS tanpa library', 'Event sourcing untuk ledger (audit by design)', 'Projection dan snapshot', 'Kapan TIDAK memakainya'],
    [N]: ['Command vs query, read model', '@nestjs/cqrs: CommandBus, QueryBus, EventBus, saga', 'Event sourcing: event store, projection, snapshot', 'Kapan TIDAK memakainya'],
  } },
  { no: 39, bagian: 4, slug: 'microservices', title: 'Microservices', jam: 10, scope: {
    [A]: ['Dekomposisi dari modular monolith', 'gRPC (Grpc.AspNetCore, protobuf)', 'YARP sebagai API gateway', 'Service discovery dengan Aspire', 'Saga (orchestration vs choreography)', 'Distributed transaction dan eventual consistency'],
    [S]: ['Dekomposisi dari modular monolith', 'Spring Cloud Gateway', 'Spring gRPC', 'Service discovery (Kubernetes vs Eureka) dan Spring Cloud Config', 'Saga (orchestration vs choreography)', 'Distributed tracing'],
    [N]: ['Nest microservices: transport TCP, NATS, RabbitMQ, Kafka, gRPC', 'Hybrid application', 'API gateway', 'Saga', 'Kapan microservices tidak diperlukan'],
  } },
  { no: 40, bagian: 4, slug: 'graphql-dan-real-time', title: 'GraphQL & real-time', jam: 7, scope: {
    [A]: ['GraphQL dengan Hot Chocolate: schema, resolver, DataLoader, filtering', 'SignalR: hub, group, scale-out dengan Redis backplane', 'Server-Sent Events'],
    [S]: ['Spring for GraphQL: schema-first, @QueryMapping, @BatchMapping', 'WebSocket dan STOMP', 'Server-Sent Events (SseEmitter) untuk notifikasi'],
    [N]: ['@nestjs/graphql code-first: resolver, DataLoader, subscription', 'WebSocket gateway dengan Socket.IO, room per tenant', 'Redis adapter untuk scale-out', 'Server-Sent Events'],
  } },
  { no: 41, bagian: 4, slug: 'performance-dan-scalability', title: 'Performance & scalability', jam: 8, scope: {
    [A]: ['Mengukur dulu: BenchmarkDotNet', 'dotnet-counters, dotnet-trace, dotnet-dump', 'GC dan alokasi memori', 'Connection pooling dan async yang benar', 'Native AOT', 'Load test dengan k6 dan horizontal scaling'],
    [S]: ['JFR, JDK Mission Control, async-profiler', 'GC (G1, ZGC) dan tuning dasar', 'Virtual threads vs thread pool', 'Connection pooling (HikariCP)', 'GraalVM native image dan AOT cache (Project Leyden)', 'Load test dengan k6'],
    [N]: ['clinic.js dan --cpu-prof', 'Event loop lag dan blocking', 'Fastify adapter', 'Cluster mode dan worker threads', 'Connection pooling (Prisma)', 'Load test dengan k6'],
  } },

  // ── Bagian V · DevOps & operasi ────────────────────────────────────────
  { no: 42, bagian: 5, slug: 'containerization-dan-local-development', title: 'Containerization & local development', jam: 5, scope: {
    [A]: ['Dockerfile multi-stage', 'Image chiseled dan user non-root', 'dotnet publish ke container tanpa Dockerfile', 'Aspire AppHost untuk orkestrasi lokal (SQL Server, Redis, RabbitMQ)'],
    [S]: ['Dockerfile multi-stage dan layered JAR', 'Buildpacks (spring-boot:build-image) dan Jib', 'User non-root dan ukuran image', 'Spring Boot Docker Compose support', 'Testcontainers saat development'],
    [N]: ['Dockerfile multi-stage untuk Node + pnpm', 'Image distroless/non-root', '.dockerignore', 'Docker Compose untuk development (hot reload)'],
  } },
  { no: 43, bagian: 5, slug: 'ci-cd-dan-supply-chain-security', title: 'CI/CD & supply chain security', jam: 6, scope: {
    [A]: ['GitHub Actions: workflow, job, matrix, cache', 'Build, test, coverage otomatis', 'Code scanning (CodeQL), Dependabot, NuGet audit', 'SBOM, build dan push image (GHCR), image signing (cosign)', 'Environment, approval, versioning, release'],
    [S]: ['GitHub Actions: workflow, job, matrix, cache Maven', 'Build, test, coverage otomatis', 'Code scanning (CodeQL), Dependabot, OWASP Dependency-Check', 'SBOM, build dan push image (GHCR), image signing (cosign)', 'Environment, approval, versioning, release'],
    [N]: ['GitHub Actions: workflow, job, matrix, cache pnpm', 'Build, test, coverage otomatis', 'Code scanning (CodeQL), Dependabot, pnpm audit', 'SBOM, build dan push image (GHCR), image signing (cosign)', 'Environment, approval, versioning, release'],
  } },
  { no: 44, bagian: 5, slug: 'observability', title: 'Observability', jam: 6, scope: {
    [A]: ['Tiga pilar: log, metric, trace', 'OpenTelemetry .NET (auto dan manual instrumentation)', 'Aspire Dashboard', 'Prometheus dan Grafana', 'Health check (liveness/readiness)', 'SLI/SLO dan alerting'],
    [S]: ['Tiga pilar: log, metric, trace', 'Micrometer (Observation API) dan OpenTelemetry', 'Actuator', 'Prometheus, Grafana, Loki, Tempo', 'Health group untuk Kubernetes', 'SLI/SLO dan alerting'],
    [N]: ['Tiga pilar: log, metric, trace', 'OpenTelemetry Node SDK', 'Pino dan korelasi log-trace', '@nestjs/terminus untuk health check', 'Prometheus metrics dan Grafana', 'SLI/SLO'],
  } },
  { no: 45, bagian: 5, slug: 'kubernetes', title: 'Kubernetes', jam: 8, scope: {
    [A]: ['Arsitektur: control plane, node, pod', 'Deployment, Service, Ingress/Gateway API', 'ConfigMap, Secret, probe, resource request/limit, HPA', 'Helm chart dan GitOps dengan Argo CD', 'Cluster lokal (kind/Docker Desktop)', 'Manifest ERP dan publish dari Aspire ke Kubernetes'],
    [S]: ['Arsitektur: control plane, node, pod', 'Deployment, Service, Ingress/Gateway API', 'ConfigMap, Secret, probe, resource request/limit, HPA', 'Helm chart dan GitOps dengan Argo CD', 'Graceful shutdown dan probe Actuator', 'Catatan OpenShift untuk lingkungan bank'],
    [N]: ['Arsitektur: control plane, node, pod', 'Deployment, Service, Ingress/Gateway API', 'ConfigMap, Secret, probe, resource request/limit, HPA', 'Helm chart dan GitOps dengan Argo CD', 'Scaling worker BullMQ terpisah dari API'],
  } },
  { no: 46, bagian: 5, slug: 'cloud-deployment-dan-operasi-production', title: 'Cloud deployment & operasi production', jam: 8, scope: {
    [A]: ['Azure Container Apps, Azure SQL, Service Bus, Key Vault, Managed Identity', 'azd dan Bicep; App Service sebagai alternatif', 'Zero-downtime deployment: rolling, blue-green, canary', 'Migrasi database expand/contract', 'Feature flags', 'Backup, disaster recovery, runbook, incident response'],
    [S]: ['AWS EKS/ECS, RDS PostgreSQL, MSK, Secrets Manager, IAM role', 'Terraform', 'Kubernetes on-prem untuk bank dan ketentuan OJK', 'Zero-downtime deployment dan migrasi expand/contract', 'Feature flags', 'Backup, disaster recovery, runbook, incident response'],
    [N]: ['GCP Cloud Run, Cloud SQL, Pub/Sub, Secret Manager, Memorystore', 'Terraform', 'Serverless untuk webhook', 'Zero-downtime deployment dan migrasi expand/contract', 'Feature flags', 'Backup, disaster recovery, runbook, incident response'],
  } },

  // ── Bagian VI · Integrasi ──────────────────────────────────────────────
  { no: 47, bagian: 6, slug: 'integrasi-layanan-indonesia', title: 'Integrasi layanan Indonesia', jam: 8, scope: {
    [A]: ['e-Faktur/Coretax DJP via PJAP (simulasi): alur faktur pajak, NPWP, NITKU', 'Mini-lab SATUSEHAT (FHIR R4): OAuth2 client credentials, resource Patient dan Encounter', 'Pengantar integrasi bank host-to-host untuk pembayaran supplier'],
    [S]: ['SNAP BI: access token B2B (signature asimetris) dan signature simetris transaksi', 'Header X-TIMESTAMP, X-SIGNATURE, X-EXTERNAL-ID, dan kode respons', 'QRIS: payload EMVCo MPM (TLV, CRC16), statis vs dinamis', 'BI-FAST (simulasi alur)', 'Simulator lokal untuk semua integrasi'],
    [N]: ['Midtrans dan Xendit: checkout, subscription/recurring, refund', 'Notifikasi webhook dan verifikasi signature', 'WhatsApp Business Platform (Cloud API): template message dan webhook', 'Email transaksional'],
  } },
  { no: 48, bagian: 6, slug: 'integrasi-dan-modernisasi-legacy', title: 'Integrasi & modernisasi legacy', jam: 8, scope: {
    [A]: ['Memetakan aplikasi .NET Framework', 'Migrasi bertahap ke .NET 10', 'WCF → CoreWCF atau gRPC', 'Strangler fig dengan YARP', 'Integrasi stored procedure dan database lama'],
    [S]: ['ISO 8583 dengan jPOS (MTI, bitmap, data element) untuk channel ATM/EDC', 'SOAP dengan Spring Web Services', 'File batch via SFTP (Spring Integration)', 'Strangler fig dan anti-corruption layer'],
    [N]: ['Migrasi bertahap Express/JavaScript → NestJS/TypeScript', 'Membungkus API lama dengan anti-corruption layer', 'Menangani integrasi pihak ketiga yang tidak andal'],
  } },
  { no: 49, bagian: 6, slug: 'ai-llm', title: 'AI/LLM', jam: 8, scope: {
    [A]: ['Konsep: token, embedding, RAG, tool calling, MCP', 'Microsoft.Extensions.AI (IChatClient)', 'Microsoft Agent Framework', 'Vector search (SQL Server 2025 / Azure AI Search)', 'Azure OpenAI dan model lokal (Ollama)', 'Guardrails, biaya, evaluasi'],
    [S]: ['Konsep: token, embedding, RAG, tool calling, MCP', 'Spring AI 2.0: ChatClient, advisor, structured output', 'Tool calling dan RAG dengan PGvector', 'MCP server/client', 'Model lokal (Ollama)', 'Guardrails, biaya, evaluasi'],
    [N]: ['Konsep: token, embedding, RAG, tool calling, MCP', 'Vercel AI SDK / LangChain.js dan streaming response', 'Tool calling dan RAG dengan pgvector', 'MCP server', 'Guardrails per tenant, biaya, evaluasi'],
  } },

  // ── Bagian VII · Topik khusus track ────────────────────────────────────
  { no: 50, bagian: 7, jam: 6, perTrack: {
    [A]: { slug: 'ef-core-lanjutan', title: 'EF Core lanjutan', scope: ['Interceptor (audit, soft delete)', 'Global query filter (multi-company, soft delete)', 'Compiled query dan compiled model', 'ExecuteUpdate/ExecuteDelete dan bulk operation', 'Temporal table dan value converter', 'Performa EF Core'] },
    [S]: { slug: 'spring-batch-lanjutan', title: 'Spring Batch lanjutan', scope: ['Job, step, chunk-oriented processing', 'Reader, processor, writer', 'Restart, skip, retry', 'Partitioning dan paralelisme', 'Job repository', 'Desain EOD: cut-off dan business date'] },
    [N]: { slug: 'multi-tenancy-lanjutan', title: 'Multi-tenancy lanjutan', scope: ['Model: database-per-tenant, schema-per-tenant, shared + RLS', 'Tenant resolution: subdomain, header, JWT', 'Tenant context dengan AsyncLocalStorage (nestjs-cls)', 'Row-Level Security PostgreSQL dengan Prisma', 'Migrasi per tenant dan noisy neighbor'] },
  } },
  { no: 51, bagian: 7, jam: 6, perTrack: {
    [A]: { slug: 'aspire-lanjutan-dan-cloud-native-dotnet', title: 'Aspire lanjutan & cloud-native .NET', scope: ['AppHost dan integrasi', 'Service defaults: telemetry, resilience, health', 'Deploy dari Aspire (azd, Kubernetes)', 'Polyglot di Aspire'] },
    [S]: { slug: 'reactive-webflux-dan-r2dbc', title: 'Reactive dengan WebFlux & R2DBC', scope: ['Reactor: Mono, Flux, backpressure', 'Spring WebFlux', 'R2DBC', 'Kapan reactive masih relevan di era virtual threads'] },
    [N]: { slug: 'nodejs-internals', title: 'Node.js internals', scope: ['Fase event loop dan libuv', 'Thread pool', 'Streams dan backpressure, Buffer', 'Memory leak dan heap snapshot', 'Diagnostics'] },
  } },
  { no: 52, bagian: 7, jam: 6, perTrack: {
    [A]: { slug: 'workflow-dan-approval-engine', title: 'Workflow & approval engine', scope: ['State machine', 'Approval bertingkat yang bisa dikonfigurasi', 'Delegasi dan eskalasi', 'Audit', 'Integrasi notifikasi'] },
    [S]: { slug: 'jvm-internals-dan-troubleshooting-production', title: 'JVM internals & troubleshooting production', scope: ['Memory area JVM dan class loading', 'GC log', 'Analisis heap dump dan thread dump', 'Memory leak dan CPU tinggi', 'Tools: jcmd, JFR, Eclipse MAT'] },
    [N]: { slug: 'monorepo-dan-shared-library', title: 'Monorepo & shared library', scope: ['Nest monorepo mode vs pnpm workspace vs Nx/Turborepo', 'Shared library', 'Build dan deploy per app'] },
  } },
  { no: 53, bagian: 7, jam: 5, perTrack: {
    [A]: { slug: 'ui-internal-razor-pages-dan-blazor', title: 'UI internal dengan Razor Pages & Blazor SSR (opsional)', scope: ['Kapan server-side UI cocok untuk sistem internal', 'Razor Pages', 'Blazor static SSR dan interaktivitas', 'Autentikasi dengan Entra ID'] },
    [S]: { slug: 'kotlin-untuk-developer-spring', title: 'Kotlin untuk developer Spring (opsional)', scope: ['Dasar Kotlin', 'Null safety dan data class', 'Pengantar coroutines', 'Spring Boot dengan Kotlin'] },
    [N]: { slug: 'serverless-nestjs', title: 'Serverless NestJS', scope: ['Arsitektur serverless', 'NestJS di Cloud Run functions dan AWS Lambda', 'Cold start dan mitigasinya', 'Kapan serverless cocok'] },
  } },
];

export const capstoneMilestones = [
  { id: 'M1', setelah: 2, fase: 3, jam: 15, title: 'Domain inti, persistence, dan transaksi' },
  { id: 'M2', setelah: 3, fase: 4, jam: 20, title: 'Security, testing, caching, background job, messaging, integrasi pihak ketiga' },
  { id: 'M3', setelah: 4, fase: 5, jam: 20, title: 'Refactor ke modular monolith + DDD, ekstrak satu service, GraphQL/real-time' },
  { id: 'M4', setelah: 5, fase: 6, jam: 15, title: 'Container, CI/CD, observability, deploy ke Kubernetes/cloud' },
  { id: 'M5', setelah: 7, setelahLabel: 'VI–VII', fase: 7, jam: 20, title: 'Integrasi lokal, legacy, fitur AI, hardening akhir' },
];

export const perbandingan = [
  { id: 'P01', slug: 'filosofi-ekosistem-dan-pasar-kerja', title: 'Filosofi, ekosistem & pasar kerja Indonesia', jam: 2 },
  { id: 'P02', slug: 'rosetta-stone', title: 'Rosetta Stone: satu konsep, tiga implementasi', jam: 3 },
  { id: 'P03', slug: 'dependency-injection-dan-lifecycle', title: 'Dependency injection & lifecycle', jam: 2 },
  { id: 'P04', slug: 'request-pipeline', title: 'Request pipeline: middleware, filter, interceptor, guard', jam: 2 },
  { id: 'P05', slug: 'data-access-dan-orm', title: 'Data access: EF Core vs JPA vs Prisma', jam: 3 },
  { id: 'P06', slug: 'model-concurrency', title: 'Model concurrency: async/await vs virtual threads vs event loop', jam: 3 },
  { id: 'P07', slug: 'security-dan-testing', title: 'Security & testing', jam: 2 },
  { id: 'P08', slug: 'performa-dan-footprint', title: 'Performa & footprint (benchmark sendiri)', jam: 4 },
  { id: 'P09', slug: 'kapan-memilih-yang-mana', title: 'Kapan memilih yang mana', jam: 2 },
];

export const lampiran = [
  { file: 'glosarium.md', title: 'Glosarium istilah', fase: 0 },
  { file: 'cheat-sheet-cli.md', title: 'Cheat sheet CLI (dotnet, mvn, nest, docker, kubectl, git)', fase: 8 },
  { file: 'troubleshooting-windows.md', title: 'Troubleshooting lingkungan di Windows', fase: 8 },
  { file: 'soal-interview-aspnet-core.md', title: 'Bank soal interview: ASP.NET Core', fase: 8 },
  { file: 'soal-interview-spring-boot.md', title: 'Bank soal interview: Spring Boot', fase: 8 },
  { file: 'soal-interview-nestjs.md', title: 'Bank soal interview: NestJS', fase: 8 },
  { file: 'referensi.md', title: 'Daftar referensi resmi & bacaan lanjutan', fase: 8 },
];
