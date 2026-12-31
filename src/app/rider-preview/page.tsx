import ComponentPreview from './ComponentPreview';
import type { CSSProperties } from 'react';
import { tokens } from '@/rider/foundation/tokens';
import { RecordingThemePreview, ThemePicker } from '@/rider/foundation/ThemePicker';
import styles from './page.module.css';

const colors = tokens.filter(token => token.light.startsWith('#'));
const spacing = tokens.filter(token => token.name.startsWith('Space/'));
const radii = tokens.filter(token => token.name.startsWith('Radius/'));
const radiusUses = ['Indikator', 'Tombol dan kolom', 'Kartu', 'Dialog'];

const examples = [
  ['Judul halaman', 'Perawatan', '--heading-32-bold-38', '32, 38'],
  ['Judul bagian', 'Jadwal berikutnya', '--heading-20-bold-24', '20, 24'],
  ['Teks utama', 'Periksa kampas rem depan.', '--text-16-regular-24', '16, 24'],
  ['Pendukung', 'Diperbarui hari ini, 08.15', '--text-14-regular-21', '14, 21'],
  ['Navigasi ponsel', 'Perjalanan', '--text-13-bold-20', '13, 20'],
  ['Odometer', '12.450 km', '--numbers-44-bold-50', '44, 50'],
];

function Palette({ items }: { items: typeof colors }) {
  return (
    <dl className={styles.palette}>
      {items.map(({ name, property, light, dark }) => (
        <div key={name}>
          <dt>
            <span className={name === 'Surface/Default' ? `${styles.swatch} ${styles.surface}` : styles.swatch}
              style={{ backgroundColor: `var(${property})` }} />
            {name}
          </dt>
          <dd>
            <span style={{ display: 'var(--show-light)' }}>{light}</span>
            <span style={{ display: 'var(--show-dark)' }}>{dark}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function Foundations() {
  return (
    <div className={styles.preview}>
      <header className={styles.header}>
        <span className={styles.wordmark} role="img" aria-label="Motiva" />
        <span className={styles.version}>Design System <span>/</span> v2.0</span>
        <ThemePicker />
      </header>
      <main>
        <h1>Fondasi visual</h1>
        <p className={styles.intro}>DM Sans untuk navigasi dan informasi. Barlow Semi Condensed untuk angka yang perlu cepat terbaca.</p>

        <section>
          <header>
            <h2>Warna</h2>
            <p>Gunakan warna status pada teks dan ikon. Grafik tetap satu warna.</p>
          </header>
          <Palette items={colors.slice(0, 12)} />
        </section>

        <section>
          <header>
            <h2>Tipografi</h2>
            <p>Ukuran dan tinggi baris dalam piksel</p>
          </header>
          <dl className={styles.type}>
            {examples.map(([label, content, token, dimensions]) => (
              <div key={token}>
                <dt>{label}</dt>
                <dd style={{ '--sample-font': `var(${token})` } as CSSProperties}>{content}</dd>
                <dd>{token.startsWith('--numbers') ? 'Barlow Semi Condensed' : 'DM Sans'} <span>/</span> {dimensions}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section>
          <header>
            <h2>Jarak dan sudut</h2>
            <p>Grid dasar 4 px. Sisakan 16 px di sisi layar ponsel.</p>
          </header>
          <ul className={styles.spacing}>
            {spacing.map(({ property, light }) => (
              <li key={property}>
                <span style={{ height: `var(${property})` }} />
                {light.replace('px', ' px')}
              </li>
            ))}
          </ul>
          <dl className={styles.radii}>
            {radii.map(({ property, light }, index) => (
              <div key={property} style={{ borderRadius: `var(${property})` }}>
                <dt>{light.replace('px', ' px')}</dt>
                <dd>{radiusUses[index]}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section>
          <header><h2>Warna interaksi dan konteks</h2></header>
          <Palette items={colors.slice(12)} />
        </section>
        <RecordingThemePreview />
        <ComponentPreview />
        <a className={styles.sessionLink} href="/rider-preview/sesi">Pratinjau sesi rider</a>
        <a className={styles.sessionLink} href="/rider-preview/beranda">Pratinjau App Shell</a>
      </main>
    </div>
  );
}
