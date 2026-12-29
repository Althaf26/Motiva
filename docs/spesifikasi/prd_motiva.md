# Product Requirements Document (PRD) — Motiva

## 1. Ringkasan & Visi Produk
* **Nama Proyek:** Motiva (Progressive Web App & Workshop Portal)
* **Platform Target:** Mobile-first Responsive Web App (PWA) & Desktop Web (Dashboard Bengkel)
* **Visi:** Menjadi asisten digital perawatan motor berbasis web tanpa hambatan instalasi yang memantau kesehatan setiap komponen secara proaktif dan menghubungkan pengendara dengan bengkel mitra melalui pertukaran data instan (QR Handover).

## 2. Target Persona
1. **Daily Commuter (Pengendara Harian):** Pengguna motor matic/bebek. Butuh pengingat simpel, indikator warna instan, dan rekomendasi bengkel terdekat.
2. **Enthusiast & Touring:** Pengguna motor sport/maxi-scooter. Butuh kustomisasi interval komponen, pelacakan rute perjalanan, dan *Wear Receipt* untuk dibagikan ke media sosial.
3. **Pemilik & Mekanik Bengkel (B2B):** Butuh dashboard web ringan untuk memindai data motor pelanggan via QR, menandai servis dalam 1 klik, dan menyimpan retensi pelanggan.

## 3. Strategi Adaptasi Web App (PWA)
* **Hybrid Odometer Engine:** Mengatasi batasan GPS *background* di browser dengan kombinasi:
  1. *Daily Commute Auto-Estimator* (cron job harian berdasarkan rata-rata km).
  2. *Quick Manual Update* & *OCR Speedometer* via kamera browser.
  3. *Active Trip Mode* (Geolocation API + Screen Wake Lock API).
* **Visualisasi Progresif:** 2D SVG Layered Diagram ringan (6 zona interaktif) untuk MVP, opsi 3D WebGL (`.glb` terkompresi) pada fase lanjutan.
* **Notifikasi Multi-Kanal:** Web Push (PWA), Email, dan WhatsApp Business API.

## 4. Inti Perhitungan: Dual-Trigger Component Health Engine
Setiap komponen dilacak berdasarkan **Jarak Tempuh (km)** DAN **Waktu (hari)**. Sisa umur efektif mengambil kondisi paling kritis:

$$L_{\text{km}} = \max\left(0,\ 1 - \frac{\text{Odo}_{\text{now}} - \text{Odo}_{\text{last}}}{\text{Interval}_{\text{km}}}\right) \times 100\%$$

$$L_{\text{time}} = \max\left(0,\ 1 - \frac{t_{\text{now}} - t_{\text{last}}}{\text{Interval}_{\text{days}}}\right) \times 100\%$$

$$L_{\text{eff}} = \min(L_{\text{km}},\ L_{\text{time}})$$

### Ambang Batas Status Visual
* **Hijau (Aman):** $L_{\text{eff}} > 30\%$
* **Kuning (Check Soon):** $10\% < L_{\text{eff}} \le 30\%$
* **Merah (Needs Attention):** $L_{\text{eff}} \le 10\%$ atau melewati batas km/tanggal.

### Prediksi Jatuh Tempo
$$\text{Sisa Hari Prediksi} = \min\left(\frac{\text{Interval}_{\text{km}} - (\text{Odo}_{\text{now}} - \text{Odo}_{\text{last}})}{\bar{d}_{\text{daily}}},\ \text{Sisa Hari Kalender}\right)$$

### Kalkulasi Keausan Perjalanan (Wear Receipt)
$$\Delta W_c = \frac{\text{Jarak Trip (km)}}{\text{Interval}_{\text{km}}(c)} \times 100\%$$

## 5. Modul Fitur Utama
* **Modul A (Garasi & Onboarding):** Login (Google/OTP WA), preset motor Indonesia (*Matic CVT, Bebek, Sport Manual, Listrik*), multi-vehicle switcher.
* **Modul B (Component Health Engine):** Urutan prioritas dari $L_{\text{eff}}$ terendah, edukasi komponen, gejala keausan.
* **Modul C (Hybrid Odometer):** Input manual, auto-estimator harian, OCR foto speedometer, Active Trip Tracker.
* **Modul D (Visualisasi Motor):** 6 zona interaktif (*engine, cooling_intake, fluids_battery, wheels_brakes, transmission, fuel*).
* **Modul E (Service Log & Analitik):** Pencatatan servis mandiri, reset komponen otomatis ke 100%, analitik biaya (`Rp/km`), ekspor PDF.
* **Modul F (Bengkel & QR Handover):** Peta bengkel terdekat (PostGIS), sesi QR temporer (15 menit), 1-tap *Mark Serviced* oleh mekanik.
* **Modul G (Trip Share & Wear Receipt):** Export PNG (9:16 & transparan) menggunakan HTML5 Canvas/SVG.

## 6. Roadmap Rilis
* **Fase 1 (MVP):** Auth, Garasi, Preset Motor, Dual-Trigger Engine, Quick Odometer + Auto-Estimator, SVG 2D, Service Log Mandiri, PWA + Web Push.
* **Fase 2 (Growth & B2B2C):** Direktori Bengkel, Workshop Portal & QR Handover, Active Trip Tracker, Wear Receipt Generator, WhatsApp Reminder, Ekspor PDF.
* **Fase 3 (Scale):** OCR Speedometer, 3D WebGL ringan, Analitik Biaya Lanjutan, Fleet Management.