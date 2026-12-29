# ADR E-02f–i · State, cache, form dan styling DS V2

**APPROVED oleh Altop pada 29 Desember 2026, Phase 7.2.**

| ID | Keputusan | Konsekuensi |
|---|---|---|
| E-02f | Context shell untuk status sesi dan pilihan motor, URL untuk konteks yang perlu dibagikan, state lokal atau reducer untuk form, wizard dan GPS. | Server tetap memiliki data resmi. Draft terikat pada akun, kendaraan dan revisi yang direview meski konteks tampilan kemudian berubah. |
| E-02g | Gunakan TanStack Query untuk cache baca di memori melalui adapter TypeScript. Pisahkan cache per akun, kendaraan dan filter. Submit eksplisit melalui adapter transaksi. | Setelah ACK baca ulang resource terdampak. Offline dengan cache menampilkan snapshot valid dan waktu konfirmasi terakhir. Reload offline menampilkan keadaan data belum tersedia. Reconnect dapat menyegarkan pembacaan. |
| E-02h | Form HTML dan FormData untuk input sederhana, reducer untuk alur bertahap, dan Zod di batas server. | Petakan error server ke field. Evaluasi React Hook Form bila pemeliharaan field dinamis menjadi kendala, terutama Catat Servis multi-tindakan. |
| E-02i | CSS custom properties untuk token semantik DS V2 dan CSS Modules untuk style komponen rider. | Terapkan cakupan tema pada shell serta overlay. Gunakan Switchback V2 dan tipografi frozen. E-07 serta E-09 tetap menentukan persistensi tema dan aset font. |

Persetujuan TanStack Query mencakup pemilihan library untuk pembacaan. Versi dan pengaturan freshness dipilih sesuai tahap fondasi dan hasil pengukuran. Retensi draft sensitif, aturan transaksi, dan penambahan dependensi berada pada lingkup review tahap terkait.

Verifikasi state melalui SC-03-01, SC-08-01 sampai SC-08-08, form dinamis melalui SC-05-06, serta styling melalui SC-09-02 sampai SC-09-08 dan DEV-QA-08/15/16. [Decision Log](DECISION_LOG.md) · [Pembahasan dan trade-off](PHASE_7_2_ARCHITECTURE_DISCUSSION.md) · [Handoff Test Matrix](../handoff/Motiva-Handoff-Test-Matrix-V1.csv) · [Backlog kanonik](../handoff/Motiva-Development-Backlog-V1.csv)
