# ADR E-02c–e · Coexistence, rendering awal dan sesi

**APPROVED oleh Altop pada 29 Desember 2026, Phase 7.2.**

| ID | Keputusan | Alasan dan konsekuensi |
|---|---|---|
| E-02c | Uji rider baru pada prefix sementara satu origin. Rider lama tetap di `/` selama coexistence dan portal legacy tetap di `/workshop`. | Kedua antarmuka bisa diuji dengan API, cookie dan service worker yang sama. Uji ulang navigasi ketika prefix dilepas. `/rider-preview` adalah nama usulan. |
| E-02d | Render shell dan content skeleton tanpa data akun. Pulihkan sesi dan muat data pribadi di browser melalui API. | Cookie refresh yang ada berlaku untuk path auth. Ukur waktu dari pembukaan halaman hingga konten akun tampil serta pemulihan saat offline atau sesi habis. |
| E-02e | Gunakan sesi API v1 bersama, satu identitas aktif per profil browser, dan access token di memori tab. | Uji rotasi, pergantian akun dan logout di dua tab. Gunakan konteks browser terpisah bila perlu menguji rider dan mitra berbeda secara bersamaan. |

Rujukan keputusan ada di [Decision Log](DECISION_LOG.md). Bukti dibutuhkan pada SC-01-06, SC-08-01, SC-08-04, SC-08-07 dan SC-09-01 serta regresi portal. URL final, detail penanganan fragment, perpindahan worker, race refresh dan kontrak identity masuk pembahasan terpisah. [Diskusi Phase 7.2](PHASE_7_2_ARCHITECTURE_DISCUSSION.md) · [Handoff Test Matrix](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)
