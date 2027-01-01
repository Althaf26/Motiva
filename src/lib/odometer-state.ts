import { ApiError } from './errors'

export function requireOdometer(vehicle: { odometerKnown: boolean }) {
  if (vehicle.odometerKnown === false)
    throw new ApiError(409, 'ODOMETER_BASELINE_REQUIRED', 'Catat pembacaan odometer pertama untuk melanjutkan.')
}

export function odometerView<T extends { odometerKnown: boolean; currentOdometer: unknown }>(vehicle: T) {
  const status = vehicle.odometerKnown ? 'known' : 'unknown'
  return { ...vehicle, currentOdometer: vehicle.odometerKnown ? vehicle.currentOdometer as T['currentOdometer'] : null,
    odometer: { status, valueKm: vehicle.odometerKnown ? Number(vehicle.currentOdometer) : null } }
}
