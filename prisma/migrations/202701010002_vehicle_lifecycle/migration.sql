ALTER TYPE odometer_source ADD VALUE 'restore';

ALTER TABLE vehicles
  ADD COLUMN archived_at timestamptz,
  ADD COLUMN restored_at timestamptz,
  ADD COLUMN lifecycle_revision integer NOT NULL DEFAULT 0,
  ADD CONSTRAINT vehicles_archived_not_primary CHECK (archived_at IS NULL OR NOT is_primary);

CREATE FUNCTION vehicle_lifecycle_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.lifecycle_revision := OLD.lifecycle_revision + 1;
  RETURN NEW;
END;
$$;
CREATE TRIGGER vehicles_lifecycle_revision BEFORE UPDATE ON vehicles
FOR EACH ROW EXECUTE FUNCTION vehicle_lifecycle_revision();
