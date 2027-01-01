export function resolveVehicle(
  vehicles: readonly { id: string; isPrimary: boolean; restoredAt?: string | null }[],
  explicit: string | null,
  selected: string | null,
): { id: string | null } | { unavailable: true } {
  if (explicit !== null) {
    return vehicles.some(vehicle => vehicle.id === explicit) ? { id: explicit } : { unavailable: true };
  }
  const vehicle = vehicles.find(item => item.id === selected) ??
    vehicles.find(item => item.isPrimary) ?? vehicles.find(item => !item.restoredAt);
  return { id: vehicle?.id ?? null };
}
