'use client';

import { useEffect, useState } from 'react';
import { readTheme, themeKey, type ThemePreference } from './theme';
import styles from './ThemePicker.module.css';

type Mode = ThemePreference | 'inherit';

function Choices({ scope, value, onChange }: {
  scope: 'app' | 'recording';
  value: Mode | undefined;
  onChange: (value: Mode) => void;
}) {
  const recording = scope === 'recording';
  const choices: [Mode, string][] = [
    recording ? ['inherit', 'Ikuti aplikasi'] : ['system', 'Sistem'],
    ['light', 'Terang'],
    ['dark', 'Gelap'],
  ];

  return (
    <fieldset className={styles.group} disabled={value === undefined}
      aria-label={recording ? 'Tema perekaman' : 'Tema aplikasi'}>
      {choices.map(([mode, text]) => (
        <label key={mode}>
          <input type="radio" name={`theme-${scope}`} value={mode}
            checked={(value ?? 'system') === mode} onChange={() => onChange(mode)} />
          <span>{text}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function ThemePicker() {
  const [preference, setPreference] = useState<ThemePreference>();
  const [temporary, setTemporary] = useState(false);

  useEffect(() => {
    function sync() {
      const mode = readTheme();
      document.documentElement.dataset.riderTheme = mode;
      setPreference(mode);
      setTemporary(false);
    }
    function onStorage(event: StorageEvent) {
      if (event.key === themeKey || event.key === null) sync();
    }
    sync();
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', sync);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', sync);
    };
  }, []);

  function select(mode: Mode) {
    if (mode === 'inherit') return;
    setPreference(mode);
    document.documentElement.dataset.riderTheme = mode;
    try {
      localStorage.setItem(themeKey, mode);
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
  }

  return (
    <div>
      <Choices scope="app" value={preference} onChange={select} />
      {temporary && <p role="status">Tema hanya berlaku di tab ini. Penyimpanan browser tidak tersedia.</p>}
    </div>
  );
}

export function RecordingThemePreview() {
  const [mode, setMode] = useState<Mode>('inherit');
  return (
    <details className={styles.demo} onToggle={event => {
      if (!event.currentTarget.open) setMode('inherit');
    }}>
      <summary>Tema perekaman</summary>
      <div data-rider-theme={mode === 'inherit' ? undefined : mode}>
        <p>Pratinjau ini memakai tema sementara. Tutup pratinjau untuk kembali ke tema aplikasi.</p>
        <Choices scope="recording" value={mode} onChange={setMode} />
      </div>
    </details>
  );
}
