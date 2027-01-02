import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import GarageLifecycleScreen from '@/rider/app/GarageLifecycleScreen';
import { lifecycleActions } from '@/rider/app/garage-lifecycle-routes';

export default async function VehicleLifecyclePage({ params }: {
  params: Promise<{ vehicleId: string; action: string }>;
}) {
  const { vehicleId, action } = await params;
  const screen = lifecycleActions.find(value => value === action);
  if (!screen) notFound();
  return <Suspense fallback={<p role="status">Memuat data motor…</p>}>
    <GarageLifecycleScreen key={vehicleId + ':' + screen} id={vehicleId} action={screen} />
  </Suspense>;
}
