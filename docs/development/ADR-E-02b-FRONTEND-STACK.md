# ADR E-02b · Stack frontend Motiva

**APPROVED oleh Altop pada 29 Desember 2026, Phase 7.2.**

## Keputusan

Gunakan **Next.js App Router, React, dan TypeScript di proyek Motiva yang sama**. Terapkan dalam strategi modernisasi rider bertahap dengan controlled cutover di tahap akhir yang disetujui di E-02a. [Decision log](DECISION_LOG.md)

## Alasan dan trade-off

Ketiga paket sudah ada di proyek. App Router memberi struktur layout dan halaman dalam build yang juga menyediakan Route Handler. React menyediakan model komponen untuk form, dialog dan state lintas interaksi. TypeScript membantu mendefinisikan dan memeriksa batas DTO. Alternatif klien TypeScript modular cocok dengan sesi Bearer saat ini, dengan kebutuhan untuk merawat komposisi UI, layout, dan routing secara terpisah. [Package manifest](../../package.json)

Risiko adopsi meliputi prioritas rute terhadap rewrite yang ada, pembagian kode server/klien, hydration, dan regresi distribusi ketika build melayani dua antarmuka. Pilihan stack memberi dasar untuk membahas trade-off tersebut. Rute, rendering data akun, sesi, library state/form, CSS, dan perubahan versi dependensi memiliki keputusan masing-masing. [Bahan diskusi Phase 7.2](PHASE_7_2_ARCHITECTURE_DISCUSSION.md)

## Bukti pada fase implementasi yang relevan

Evaluasi build di lingkungan uji, paritas URL dan fungsi lintas ukuran layar, serta regresi alur rider lama dan portal. Gunakan SC-09-01 untuk paritas fungsi dan SC-10-05 untuk traceability rute dan state. Ukur waktu sampai konten rider berguna dan ukuran JavaScript berdasarkan alur yang sama. [Handoff Test Matrix](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)
