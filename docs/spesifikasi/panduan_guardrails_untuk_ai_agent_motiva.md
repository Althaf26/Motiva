# Agent Coding Guidelines — Motiva

Gunakan dokumen ini sebagai aturan wajib saat menulis atau memodifikasi kode untuk proyek **Motiva**.

## 1. Prinsip Arsitektur & Konvensi Kode
* **Framework:** Next.js 15+ App Router (`params` pada Route Handler bertipe `Promise<{ ... }>` dan wajib di-`await`).
* **Validasi:** Seluruh payload `POST`/`PATCH` wajib divalidasi menggunakan `zod` sebelum menyentuh database.
* **Serialisasi JSON:** Prisma mengembalikan tipe `Decimal` dan `BigInt` untuk odometer dan biaya (`totalCost`, `itemCost`). **Selalu konversi** ke `Number(...)` sebelum mengembalikan respons via `NextResponse.json()`.
* **Single Source of Truth untuk Health Engine:** Seluruh perhitungan persentase sisa umur (`life_km_pct`, `life_time_pct`, `effective_life_pct`, `health_status`, `estimated_due_date`) wajib menggunakan fungsi terpusat di `lib/health.ts`. Jangan menduplikasi rumus di komponen UI atau route lain.

## 2. Aturan Keamanan & Integritas Data (Wajib)
* **Anti-IDOR (Ownership Check):** Setiap query pada `/api/v1/vehicles/[vehicleId]/*` wajib menyertakan filter `userId: authUser.userId` pada tabel `Vehicle`.
* **Transaksi Atomik:** Operasi yang mengubah lebih dari 1 tabel (seperti `POST /vehicles`, `POST /service-records`, `POST /trips`, dan `POST /workshop/handover/sessions/:token/complete`) **wajib** dibungkus dalam `prisma.$transaction(async (tx) => { ... })`.
* **Proteksi Backdated Service:** Saat mencatat servis (`action === 'replace'`), hanya perbarui `lastServiceOdo` dan `lastServiceDate` pada `VehicleComponent` jika `serviceDate >= existing.lastServiceDate` DAN `odometerAtService >= existing.lastServiceOdo`.
* **Privasi QR Handover:** Endpoint `GET /workshop/handover/sessions/:token/vehicle` **dilarang keras** mengembalikan data tabel `trips`, koordinat GPS, atau alamat rumah pengguna.
* **Idempotency:** Endpoint mutasi utama (`POST /service-records`, `POST /trips`, `POST /complete`) harus siap menerima header `Idempotency-Key` untuk mencegah duplikasi saat PWA melakukan sinkronisasi *offline*.

## 3. Penanganan PostGIS di Prisma
* Kolom `workshops.location_geo` bertipe `Unsupported("geography(Point, 4326)")`.
* Untuk insert/update lokasi bengkel dan pencarian radius terdekat (`ST_DWithin`, `ST_Distance`), gunakan `prisma.$queryRaw` atau `prisma.$executeRaw` dengan parameter terikat (*tagged template literal*) untuk mencegah SQL Injection.

## 4. Struktur Folder Target
```text
src/
├── app/
│   ├── api/v1/
│   │   ├── auth/
│   │   ├── vehicles/[vehicleId]/
│   │   │   ├── dashboard/route.ts
│   │   │   ├── odometer/route.ts
│   │   │   ├── service-records/route.ts
│   │   │   └── trips/route.ts
│   │   ├── workshops/
│   │   └── handover/
│   ├── (rider)/          # PWA Rider UI
│   └── (workshop)/       # Workshop Partner Portal UI
├── lib/
│   ├── prisma.ts         # Prisma singleton
│   ├── auth.ts           # JWT / Session helper
│   └── health.ts         # Dual-Trigger Component Health Engine
└── prisma/
    ├── schema.prisma
    └── seed.ts           # Preset komponen motor Indonesia
```