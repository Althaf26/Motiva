import { Suspense } from 'react'
import GarageWizard from '@/rider/app/GarageWizard'

export default function AddVehiclePage() {
  return <Suspense fallback={<p role="status">Memuat Tambah motor…</p>}><GarageWizard /></Suspense>
}
