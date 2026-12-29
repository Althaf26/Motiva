import type { ReactNode } from 'react';
import { foundationCss } from '@/rider/foundation/tokens';
import { initialThemeScript } from '@/rider/foundation/theme';
import '@/rider/foundation/foundation.css';

export const metadata = {
  title: 'Fondasi visual · Motiva DS V2',
  robots: { index: false, follow: false },
};

export default function RiderLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" data-rider-theme="system" suppressHydrationWarning>
      <head>
        <style>{foundationCss}</style>
        <script dangerouslySetInnerHTML={{ __html: initialThemeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
