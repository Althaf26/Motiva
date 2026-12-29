// Server-only inputs. Keep the frozen files out of the browser bundle.
import handoff from '../../../docs/handoff/Tokens.json';
import typography from '../../../design/phase-6/frozen/Typography.json';

const [light, dark] = handoff.collections[0].modes;
if (light.name !== 'Light' || dark.name !== 'Dark') throw new Error('Periksa mode DS V2');

function cssName(name: string) {
  return '--' + name.replace(/([a-z])([A-Z])/g, '$1-$2').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase();
}

type Value = number | { r: number; g: number; b: number; a: number };
function cssValue(value: Value) {
  if (typeof value === 'number') return value + 'px';
  const channels = [value.r, value.g, value.b];
  if (value.a !== 1) channels.push(value.a);
  return '#' + channels.map(c => Math.round(255 * c).toString(16).padStart(2, '0')).join('').toUpperCase();
}

export const tokens = handoff.variables.map(({ name, values }) => {
  const modes: Record<string, { value: Value }> = values;
  return { name, property: cssName(name), light: cssValue(modes[light.id].value), dark: cssValue(modes[dark.id].value) };
});

const typeScale = typography.text_styles.map(({ name, style }) => {
  const family = style.font_family === 'DM Sans' ? 'var(--font-ui)' : 'var(--font-display)';
  const weight = style.font_style === 'Bold' ? 700 : 400;
  return cssName(name) + ':' + weight + ' ' + style.font_size / 16 + 'rem/' + style.line_height.value / 16 + 'rem ' + family;
}).join(';');

function palette(mode: 'light' | 'dark') {
  return [
    'color-scheme:' + mode,
    '--wordmark:var(--wordmark-' + mode + ')',
    ...tokens.filter(token => token.light !== token.dark).map(token => token.property + ':' + token[mode]),
    '--show-light:' + (mode === 'light' ? 'inline' : 'none'),
    '--show-dark:' + (mode === 'dark' ? 'inline' : 'none'),
  ].join(';');
}

// System mode responds to OS changes even before hydration. A nested recording
// override can switch in either direction independently of the root.
export const foundationCss = `
  [data-rider-theme] {
    ${tokens.filter(t => t.light === t.dark).map(t => t.property + ':' + t.light).join(';')};
    ${typeScale};
    ${palette('light')};
  }
  [data-rider-theme="dark"] { ${palette('dark')} }
  @media (prefers-color-scheme: dark) {
    [data-rider-theme="system"] { ${palette('dark')} }
  }
`;
