-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "postgis";

-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('rider', 'workshop_admin', 'super_admin');

-- CreateEnum
CREATE TYPE "subscription_tier" AS ENUM ('free', 'pro');

-- CreateEnum
CREATE TYPE "transmission_type" AS ENUM ('matic_cvt', 'bebek_semi', 'sport_manual', 'electric');

-- CreateEnum
CREATE TYPE "odometer_source" AS ENUM ('manual', 'auto_estimate', 'trip', 'ocr', 'workshop', 'service');

-- CreateEnum
CREATE TYPE "service_action" AS ENUM ('replace', 'inspect', 'clean', 'adjust');

-- CreateEnum
CREATE TYPE "handover_status" AS ENUM ('pending', 'connected', 'completed', 'expired', 'revoked');

-- CreateEnum
CREATE TYPE "notification_channel" AS ENUM ('web_push', 'whatsapp', 'email');

-- CreateEnum
CREATE TYPE "health_threshold" AS ENUM ('warning_30', 'critical_10', 'overdue');

-- CreateEnum
CREATE TYPE "delivery_state" AS ENUM ('queued', 'sending', 'sent', 'skipped', 'failed');

-- CreateTable
CREATE TABLE "users" (
    "google_sub" VARCHAR(255),
    "notification_channels" "notification_channel"[] DEFAULT ARRAY['web_push']::"notification_channel"[],
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(255),
    "phone_wa" VARCHAR(25),
    "password_hash" TEXT,
    "avatar_url" TEXT,
    "role" "user_role" NOT NULL DEFAULT 'rider',
    "subscription_tier" "subscription_tier" NOT NULL DEFAULT 'free',
    "subscription_expires_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_subscriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "user_agent" VARCHAR(255),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicles" (
    "auto_estimate_through" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "nickname" VARCHAR(80) NOT NULL,
    "brand" VARCHAR(60) NOT NULL,
    "model" VARCHAR(80) NOT NULL,
    "year" SMALLINT,
    "transmission_type" "transmission_type" NOT NULL DEFAULT 'matic_cvt',
    "plate_number" VARCHAR(20),
    "paint_hex" CHAR(7) NOT NULL DEFAULT '#2563EB',
    "current_odometer" DECIMAL(11,2) NOT NULL DEFAULT 0,
    "is_odometer_estimated" BOOLEAN NOT NULL DEFAULT false,
    "daily_avg_km" DECIMAL(6,1) NOT NULL DEFAULT 20.0,
    "auto_estimate_enabled" BOOLEAN NOT NULL DEFAULT false,
    "auto_estimate_days" SMALLINT[] DEFAULT ARRAY[1, 2, 3, 4, 5]::SMALLINT[],
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "component_templates" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "category" VARCHAR(60) NOT NULL,
    "zone_key" VARCHAR(40) NOT NULL,
    "applicable_transmissions" "transmission_type"[],
    "default_km_interval" INTEGER NOT NULL,
    "default_day_interval" INTEGER NOT NULL,
    "education_desc" TEXT NOT NULL,
    "wear_symptoms" TEXT,
    "display_order" SMALLINT NOT NULL DEFAULT 100,

    CONSTRAINT "component_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_components" (
    "base_service_date" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "base_service_odo" DECIMAL(11,2) NOT NULL DEFAULT 0,
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "vehicle_id" UUID NOT NULL,
    "template_id" UUID,
    "custom_name" VARCHAR(100) NOT NULL,
    "zone_key" VARCHAR(40) NOT NULL,
    "km_interval" INTEGER NOT NULL,
    "day_interval" INTEGER NOT NULL,
    "last_service_odo" DECIMAL(11,2) NOT NULL,
    "last_service_date" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "vehicle_components_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "odometer_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "vehicle_id" UUID NOT NULL,
    "odometer_value" DECIMAL(11,2) NOT NULL,
    "delta_km" DECIMAL(11,2) NOT NULL DEFAULT 0,
    "source" "odometer_source" NOT NULL,
    "ocr_image_url" TEXT,
    "logged_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "odometer_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workshops" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "owner_user_id" UUID,
    "name" VARCHAR(150) NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "address" TEXT NOT NULL,
    "city" VARCHAR(80) NOT NULL,
    "location_geo" geography(Point, 4326) NOT NULL,
    "phone_wa" VARCHAR(25),
    "operating_hours" JSONB NOT NULL DEFAULT '{}',
    "services_offered" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_official_partner" BOOLEAN NOT NULL DEFAULT false,
    "partner_expires_at" TIMESTAMPTZ,
    "rating_avg" DECIMAL(2,1) NOT NULL DEFAULT 0.0,
    "review_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "workshops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_records" (
    "write_order" BIGSERIAL NOT NULL,
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "vehicle_id" UUID NOT NULL,
    "workshop_id" UUID,
    "workshop_name_snapshot" VARCHAR(150),
    "service_date" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "odometer_at_service" DECIMAL(11,2) NOT NULL,
    "total_cost" BIGINT NOT NULL DEFAULT 0,
    "receipt_url" TEXT,
    "is_verified_partner" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "service_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_record_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "service_record_id" UUID NOT NULL,
    "vehicle_component_id" UUID,
    "component_name_snapshot" VARCHAR(100) NOT NULL,
    "action" "service_action" NOT NULL DEFAULT 'replace',
    "part_brand" VARCHAR(100),
    "item_cost" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "service_record_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trips" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "vehicle_id" UUID NOT NULL,
    "title" VARCHAR(120),
    "distance_km" DECIMAL(8,2) NOT NULL,
    "duration_sec" INTEGER NOT NULL,
    "top_speed_kmh" DECIMAL(5,1),
    "avg_speed_kmh" DECIMAL(5,1),
    "route_geojson" JSONB,
    "wear_snapshot_json" JSONB NOT NULL DEFAULT '[]',
    "started_at" TIMESTAMPTZ NOT NULL,
    "ended_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "handover_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "token" VARCHAR(64) NOT NULL,
    "workshop_id" UUID NOT NULL,
    "vehicle_id" UUID,
    "rider_user_id" UUID,
    "service_record_id" UUID,
    "status" "handover_status" NOT NULL DEFAULT 'pending',
    "expires_at" TIMESTAMPTZ NOT NULL,
    "connected_at" TIMESTAMPTZ,
    "completed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "handover_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "vehicle_component_id" UUID NOT NULL,
    "channel" "notification_channel" NOT NULL,
    "threshold_type" "health_threshold" NOT NULL,
    "last_service_ref_date" DATE NOT NULL,
    "sent_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "state" "delivery_state" NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_try_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claim_token" UUID,
    "last_error" VARCHAR(80),
    "delivered_to" UUID[] DEFAULT ARRAY[]::UUID[],

    CONSTRAINT "notification_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "refresh_hash" CHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "revoked_at" TIMESTAMPTZ,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otp_challenges" (
    "id" UUID NOT NULL,
    "channel" "notification_channel" NOT NULL,
    "destination" VARCHAR(255) NOT NULL,
    "code_hash" CHAR(64) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_rate_limits" (
    "key" CHAR(64) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "expires_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "auth_rate_limits_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "worker_state" (
    "name" VARCHAR(40) NOT NULL,
    "through" TIMESTAMPTZ,
    "cursor" UUID,
    "run_for" TIMESTAMPTZ,

    CONSTRAINT "worker_state_pkey" PRIMARY KEY ("name")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" CHAR(64) NOT NULL,
    "request_hash" CHAR(64) NOT NULL,
    "response" JSONB NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integration_quotas" (
    "key" VARCHAR(128) NOT NULL,
    "used" INTEGER NOT NULL DEFAULT 1,
    "expires_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "integration_quotas_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_google_sub_key" ON "users"("google_sub");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_wa_key" ON "users"("phone_wa");

-- CreateIndex
CREATE UNIQUE INDEX "push_subscriptions_endpoint_key" ON "push_subscriptions"("endpoint");

-- CreateIndex
CREATE INDEX "idx_push_subs_user" ON "push_subscriptions"("user_id");

-- CreateIndex
CREATE INDEX "idx_vehicles_user" ON "vehicles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "component_templates_code_key" ON "component_templates"("code");

-- CreateIndex
CREATE INDEX "idx_vc_vehicle_active" ON "vehicle_components"("vehicle_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "uq_vehicle_template" ON "vehicle_components"("vehicle_id", "template_id");

-- CreateIndex
CREATE INDEX "idx_odo_logs_vehicle_time" ON "odometer_logs"("vehicle_id", "logged_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "workshops_slug_key" ON "workshops"("slug");

-- CreateIndex
CREATE INDEX "idx_workshops_geo" ON "workshops" USING GIST ("location_geo");

-- CreateIndex
CREATE INDEX "idx_workshops_partner" ON "workshops"("is_official_partner");

-- CreateIndex
CREATE INDEX "idx_service_records_vehicle_date" ON "service_records"("vehicle_id", "service_date" DESC);

-- CreateIndex
CREATE INDEX "idx_service_records_workshop" ON "service_records"("workshop_id");

-- CreateIndex
CREATE INDEX "idx_sri_record" ON "service_record_items"("service_record_id");

-- CreateIndex
CREATE INDEX "idx_sri_component" ON "service_record_items"("vehicle_component_id");

-- CreateIndex
CREATE INDEX "idx_trips_vehicle_time" ON "trips"("vehicle_id", "started_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "handover_sessions_token_key" ON "handover_sessions"("token");

-- CreateIndex
CREATE INDEX "idx_handover_workshop_status" ON "handover_sessions"("workshop_id", "status");

-- CreateIndex
CREATE INDEX "idx_handover_expires" ON "handover_sessions"("expires_at");

-- CreateIndex
CREATE INDEX "idx_notification_ready" ON "notification_logs"("state", "next_try_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_notif_once_per_cycle" ON "notification_logs"("vehicle_component_id", "channel", "threshold_type", "last_service_ref_date");

-- CreateIndex
CREATE UNIQUE INDEX "auth_sessions_refresh_hash_key" ON "auth_sessions"("refresh_hash");

-- CreateIndex
CREATE INDEX "idx_auth_sessions_user" ON "auth_sessions"("user_id");

-- CreateIndex
CREATE INDEX "idx_auth_sessions_expiry" ON "auth_sessions"("expires_at");

-- CreateIndex
CREATE INDEX "idx_otp_challenges_expiry" ON "otp_challenges"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "otp_challenges_channel_destination_key" ON "otp_challenges"("channel", "destination");

-- CreateIndex
CREATE INDEX "idx_auth_rate_limits_expiry" ON "auth_rate_limits"("expires_at");

-- CreateIndex
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");

-- CreateIndex
CREATE INDEX "integration_quotas_expires_at_idx" ON "integration_quotas"("expires_at");

-- AddForeignKey
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_components" ADD CONSTRAINT "vehicle_components_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_components" ADD CONSTRAINT "vehicle_components_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "component_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "odometer_logs" ADD CONSTRAINT "odometer_logs_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workshops" ADD CONSTRAINT "workshops_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_records" ADD CONSTRAINT "service_records_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_records" ADD CONSTRAINT "service_records_workshop_id_fkey" FOREIGN KEY ("workshop_id") REFERENCES "workshops"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_record_items" ADD CONSTRAINT "service_record_items_service_record_id_fkey" FOREIGN KEY ("service_record_id") REFERENCES "service_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_record_items" ADD CONSTRAINT "service_record_items_vehicle_component_id_fkey" FOREIGN KEY ("vehicle_component_id") REFERENCES "vehicle_components"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "handover_sessions" ADD CONSTRAINT "handover_sessions_workshop_id_fkey" FOREIGN KEY ("workshop_id") REFERENCES "workshops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "handover_sessions" ADD CONSTRAINT "handover_sessions_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "handover_sessions" ADD CONSTRAINT "handover_sessions_rider_user_id_fkey" FOREIGN KEY ("rider_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "handover_sessions" ADD CONSTRAINT "handover_sessions_service_record_id_fkey" FOREIGN KEY ("service_record_id") REFERENCES "service_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_logs" ADD CONSTRAINT "notification_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_logs" ADD CONSTRAINT "notification_logs_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_logs" ADD CONSTRAINT "notification_logs_vehicle_component_id_fkey" FOREIGN KEY ("vehicle_component_id") REFERENCES "vehicle_components"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Avoid two primary vehicles for one person even if writes use different app servers.
CREATE UNIQUE INDEX uq_vehicle_owner_primary ON vehicles(user_id) WHERE is_primary;
CREATE UNIQUE INDEX uq_component_name ON vehicle_components(vehicle_id, lower(btrim(custom_name)));
CREATE UNIQUE INDEX uq_record_component ON service_record_items(service_record_id, vehicle_component_id);
CREATE INDEX idx_workshop_customer_history ON service_records(workshop_id, service_date DESC);
CREATE INDEX idx_workshop_owner ON workshops(owner_user_id);
CREATE INDEX idx_session_live ON handover_sessions(expires_at) WHERE status IN ('pending','connected');
CREATE INDEX idx_active_components ON vehicle_components(vehicle_id) WHERE is_active;
CREATE INDEX idx_enabled_estimates ON vehicles(auto_estimate_through, id) WHERE auto_estimate_enabled;
ALTER TABLE vehicles ADD CONSTRAINT check_vehicle_values CHECK(current_odometer >= 0 AND daily_avg_km >= 0 AND
 auto_estimate_days <@ ARRAY[1,2,3,4,5,6,7]::smallint[] AND
 (NOT auto_estimate_enabled OR (daily_avg_km>0 AND cardinality(auto_estimate_days)>0)));
ALTER TABLE vehicle_components ADD CONSTRAINT check_component_values CHECK(km_interval>0 AND day_interval>0 AND last_service_odo>=0 AND base_service_odo>=0);
ALTER TABLE service_records ADD CONSTRAINT check_service_values CHECK(total_cost>=0 AND odometer_at_service>=0);
ALTER TABLE service_record_items ADD CONSTRAINT check_item_cost CHECK(item_cost>=0);
ALTER TABLE trips ADD CONSTRAINT check_trip_values CHECK(distance_km>0 AND duration_sec>0 AND ended_at>started_at);
ALTER TABLE odometer_logs ADD CONSTRAINT check_log_value CHECK(odometer_value>=0);
