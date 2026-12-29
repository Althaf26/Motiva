# Technical Constraints — Motiva Frontend

Batasan implementasi. Ketentuan approved diambil dari project context dan handoff. Pilihan teknis masih harus diaudit/di-ADR; dokumen ini tidak memilih library frontend final.

## Eksisting dan boundary

| Item | Fakta inventory | Perlakuan saat Phase 7.1 |
|---|---|---|
| Stack | Next 16.5.3, React 19.2.6, TS 5.9.3, Prisma 6.19.0, Node engine >=22.14, Zod, Redis, Leaflet, web-push | Verifikasi lockfile/versions dan entrypoints, bukan memaksa upgrade. |
| Frontend | `client/*.js` + `client/style.css` → `scripts/client.mjs` → `public/motiva.html`; next rewrite / dan /workshop | Identifikasi code yang dapat dipakai ulang, UI yang diganti, dependensi/shared portal. |
| Backend | `src/app/api/v1/`, `src/lib/`, `prisma/`, `tests/`, `integrations/` | Audit contract/model/test terhadap UX baru. Tidak migrasi/ubah API tanpa approval. |
| Legacy scope | OTP, Pro, partner/workshop, existing services | Di luar redesign, tetap lindungi regressions dan data pengguna. |
| Branding | Switchback V2, docs handoff token final dan native freeze | Verifikasi asset/font, hindari token V1. |

## Data integrity, security, privacy

- API/backend otoritatif untuk auth, permission, ownership, kesehatan komponen, interval, odometer, transaksi; komponen UI fokus penyajian dan request. Type/validation per boundary; error contract perlu audit.
- Stable account_id/vehicle_id; cache/query scope per akun dan kendaraan; jangan bocorkan satu akun ke lain. Saat switch/logout/archive, invalidasi atau isolasi data/draft. Jangan pin mutation ke active vehicle yang bisa berubah setelah draft dibuat. Review menampilkan kendaraan target.
- Idempotency key per logical transaction; saat timeout baca status/versi terbaru, jangan double add distance atau double reset. Konflik harus menahan commit sampai review. Atomic write bila perubahan multi-entity, transactional audit log. Preserve histories.
- Auth: email/password min 8, Google, Resend verification/recovery. Phone opsional tanpa OTP SMS/WA. Existing endpoint OTP/Google belum membuktikan kontrak auth baru ada. Jangan hardcode token/mengirim email nyata saat testing. Evaluasi session, cookies, CSRF/authorization, recovery expiration/rate-limiting dan status reauth di audit.
- API validation server-side (Zod yang ada), anti-IDOR ownership, parameterized queries, aman menyerialisasi BigInt/Decimal tanpa kehilangan presisi; jangan melonggarkan security untuk mockup.
- GPS: browser permission/sensor, foreground limitations, explicit processing, retention policy pending, no auto-upload, draft per akun/kendaraan. Jangan log koordinat, auth/token, email/telepon nyata, data ride ke artifact/chat. Debug/test gunakan fixture sintetis.
- Trip manual rute estimasi + manual jarak fallback; GPS tanpa tujuan; adapter Google Maps primary/Geoapify backup (usulan implementasi, provider approved secara arah produk). Mode motor, biaya, rate limit, Terms, attribution dan izin diverifikasi sebelum integrasi. Jangan mengikat provider key rahasia ke client; key publik dengan restriksi sesuai layanan bila disetujui. No silent car-mode substitution.
- Catalog: verified source + year/variant/configuration, versi preset, hak foto. Backend menyimpan provenance; UI menampilkan status verifikasi/fallback. Fixture hanya di test/dev. Cakupan katalog belum final; jangan scrape sembarang.

## State/UX dan test

- Shell responsive dan accessible, CSS tokens final, theme System mengikuti preferensi perangkat dan persistensi sesuai policy yang belum difinalisasi. Skeleton initial load, preserve last data refresh dengan stale feedback, error recoverable, retry idempotent, no-cache/empty.
- Form: min 44 px target, error inline/aria, accessible dialog/keyboard, password managers/paste, review untuk dampak transaksi, disable during submit dengan status jelas.
- QA design ≠ runtime; target devices/browser dari matrix. Unit + integration + E2E + visual comparison + manual a11y. Tidak menganggap automated lint/testing menggantikan device keyboard/GPS/zoom/VoiceOver/NVDA.
- Perubahan business rule, route/API schema, dependencies utama, tab navigation dan layout locked perlu persetujuan. Jangan mengubah aturan domain lama tanpa mapping dengan keputusan user baru. Untuk gap gunakan ADR/contract issue.

## Environment dan migration

- Jangan gunakan `.env` sebagai dokumentasi atau memasukkannya ke artifact/commit. `.env.example` menjadi daftar nama config, jangan menyalin secret. Jangan print nilai config, token atau credential.
- Local DB dev/test terisolasi, Redis/worker sandbox, auth emails/maps/notif dinonaktifkan/mock hingga user setujui real call. Seed/migration/DB reset dan `setup:local` hanya setelah target dikonfirmasi; script setup lama dapat menulis/migrasi/seed.
- Jangan membuat Git/branch atau push tanpa approval. Git belum ada di root berdasarkan preflight saat ini; minta user menentukan repo sumber dan strategi baseline sebelum coding. Pastikan .gitignore, file besar frozen, data sensitif, node_modules dan output build tidak ikut commit.
- Phase 7.2 pilih migration strategy, rollback plan, API/schema ownership dan observability; jangan memilih cutover dari asumsi bahwa old frontend bisa dihapus.
- Budget provider, data catalog dan infrastruktur masih terbuka. Tidak mengaktifkan biaya layanan, deployment, atau konfigurasi produksi pada preparation.
