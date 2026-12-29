-- Original presets used the registration date and mileage as placeholders.
-- Only recover a confirmed replacement if the actual service matches both values.
ALTER TABLE "vehicle_components"
  ADD COLUMN "base_km_confirmed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "base_date_confirmed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "has_replacement" BOOLEAN NOT NULL DEFAULT false;

UPDATE "vehicle_components" AS c SET "has_replacement" = true
WHERE EXISTS (
  SELECT 1 FROM "service_record_items" AS i
  JOIN "service_records" AS r ON r.id = i.service_record_id
  WHERE i.vehicle_component_id = c.id AND r.vehicle_id = c.vehicle_id
    AND i.action = 'replace' AND r.service_date = c.last_service_date
    AND r.odometer_at_service = c.last_service_odo
);
