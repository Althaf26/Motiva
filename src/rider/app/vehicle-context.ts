export function resolveVehicle(
  vehicles: readonly { id: string; isPrimary: boolean }[],
  explicit: string | null,
  selected: string | null,
): { id: string | null } | { unavailable: true } {
  if (explicit !== null) {
    return vehicles.some(vehicle => vehicle.id === explicit) ? { id: explicit } : { unavailable: true };
  }
  const vehicle = vehicles.find(item => item.id === selected) ??
    vehicles.find(item => item.isPrimary) ?? vehicles[0];
  return { id: vehicle?.id ?? null };
}
