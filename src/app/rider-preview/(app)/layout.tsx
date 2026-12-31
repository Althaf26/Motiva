import type { ReactNode } from 'react';
import AppShell from '@/rider/app/AppShell';

export default function RiderAppLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
