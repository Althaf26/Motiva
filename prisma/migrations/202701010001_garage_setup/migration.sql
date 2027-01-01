ALTER TABLE vehicles
  ADD COLUMN odometer_known boolean NOT NULL DEFAULT true,
  ADD COLUMN estimate_locked boolean NOT NULL DEFAULT false,
  ADD COLUMN setup_snapshot jsonb;
CREATE TABLE garage_drafts (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  id uuid NOT NULL UNIQUE,
  revision integer NOT NULL,
  selection jsonb NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX garage_drafts_expires_at_idx ON garage_drafts(expires_at);
CREATE TABLE garage_operations (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  intent_digest text,
  expires_at timestamptz NOT NULL,
  receipt_until timestamptz,
  vehicle_id uuid
);
CREATE INDEX garage_operations_user_id_idx ON garage_operations(user_id);
CREATE TABLE garage_presets (
  id uuid PRIMARY KEY,
  label text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('manufacturer', 'generic')),
  source text NOT NULL CHECK (length(trim(source)) > 0),
  transmission transmission_type NOT NULL,
  actions jsonb NOT NULL
);
CREATE TABLE garage_catalog_entries (
  id uuid PRIMARY KEY,
  market text NOT NULL CHECK (market = 'ID'),
  brand varchar(60) NOT NULL,
  model varchar(80) NOT NULL,
  year smallint NOT NULL,
  variant text NOT NULL,
  transmission transmission_type NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  provenance text NOT NULL CHECK (length(trim(provenance)) > 0),
  published boolean NOT NULL DEFAULT false,
  preset_id uuid REFERENCES garage_presets(id) ON DELETE RESTRICT,
  UNIQUE (market, brand, model, year, variant)
);
-- Preset versions are append-only. Update the catalog reference to publish a successor.
CREATE FUNCTION garage_preset_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Garage preset versions are immutable';
END;
$$;
CREATE TRIGGER garage_preset_immutable BEFORE UPDATE ON garage_presets
FOR EACH ROW EXECUTE FUNCTION garage_preset_immutable();

CREATE FUNCTION garage_catalog_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.revision := OLD.revision + 1;
  RETURN NEW;
END;
$$;
CREATE TRIGGER garage_catalog_revision BEFORE UPDATE ON garage_catalog_entries
FOR EACH ROW EXECUTE FUNCTION garage_catalog_revision();
