# Arsitektur Teknis & Skema Database — Motiva

## 1. Tech Stack Rekomendasi
* **Frontend (PWA):** Next.js (App Router) + TypeScript + Tailwind CSS + Serwist/PWA
* **Visualisasi & Export:** SVG Interaktif (MVP), Three.js (Fase 2), HTML5 Canvas (`html-to-image`)
* **Peta & Geolokasi:** Mapbox GL JS / Leaflet + OpenStreetMap
* **Backend & ORM:** Next.js App Router API Routes + Prisma ORM + Zod
* **Database:** PostgreSQL 15+ dengan ekstensi `pgcrypto` dan `postgis`
* **Cache & Real-time:** Redis (Idempotency & TTL) + WebSockets / Supabase Realtime (QR Handover)
* **Storage & OCR:** Cloudflare R2 / AWS S3 + Vision API

## 2. Prisma Schema (`prisma/schema.prisma`)

```prisma
generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["postgresqlExtensions"]
}

datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  extensions = [pgcrypto, postgis]
}

enum UserRole {
  rider
  workshop_admin
  super_admin
  @@map("user_role")
}

enum SubscriptionTier {
  free
  pro
  @@map("subscription_tier")
}

enum TransmissionType {
  matic_cvt
  bebek_semi
  sport_manual
  electric
  @@map("transmission_type")
}

enum OdometerSource {
  manual
  auto_estimate
  trip
  ocr
  workshop
  @@map("odometer_source")
}

enum ServiceAction {
  replace
  inspect
  clean
  adjust
  @@map("service_action")
}

enum HandoverStatus {
  pending
  connected
  completed
  expired
  revoked
  @@map("handover_status")
}

enum NotificationChannel {
  web_push
  whatsapp
  email
  @@map("notification_channel")
}

enum HealthThreshold {
  warning_30
  critical_10
  overdue
  @@map("health_threshold")
}

model User {
  id                    String           @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  name                  String           @db.VarChar(120)
  email                 String?          @unique @db.VarChar(255)
  phoneWa               String?          @unique @map("phone_wa") @db.VarChar(25)
  passwordHash          String?          @map("password_hash")
  avatarUrl             String?          @map("avatar_url")
  role                  UserRole         @default(rider)
  subscriptionTier      SubscriptionTier @default(free) @map("subscription_tier")
  subscriptionExpiresAt DateTime?        @map("subscription_expires_at") @db.Timestamptz()
  createdAt             DateTime         @default(now()) @map("created_at") @db.Timestamptz()
  updatedAt             DateTime         @updatedAt @map("updated_at") @db.Timestamptz()

  pushSubscriptions PushSubscription[]
  vehicles          Vehicle[]
  ownedWorkshops    Workshop[]         @relation("WorkshopOwner")
  handoverSessions  HandoverSession[]  @relation("RiderHandovers")
  notificationLogs  NotificationLog[]

  @@map("users")
}

model PushSubscription {
  id        String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  userId    String   @map("user_id") @db.Uuid
  endpoint  String   @unique
  p256dh    String
  auth      String
  userAgent String?  @map("user_agent") @db.VarChar(255)
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz()

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId], map: "idx_push_subs_user")
  @@map("push_subscriptions")
}

model Vehicle {
  id                  String           @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  userId              String           @map("user_id") @db.Uuid
  nickname            String           @db.VarChar(80)
  brand               String           @db.VarChar(60)
  model               String           @db.VarChar(80)
  year                Int?             @db.SmallInt
  transmissionType    TransmissionType @default(matic_cvt) @map("transmission_type")
  plateNumber         String?          @map("plate_number") @db.VarChar(20)
  paintHex            String           @default("#2563EB") @map("paint_hex") @db.Char(7)
  currentOdometer     Decimal          @default(0) @map("current_odometer") @db.Decimal(10, 1)
  isOdometerEstimated Boolean          @default(false) @map("is_odometer_estimated")
  dailyAvgKm          Decimal          @default(20.0) @map("daily_avg_km") @db.Decimal(6, 1)
  autoEstimateEnabled Boolean          @default(false) @map("auto_estimate_enabled")
  autoEstimateDays    Int[]            @default([1, 2, 3, 4, 5]) @map("auto_estimate_days") @db.SmallInt
  isPrimary           Boolean          @default(false) @map("is_primary")
  createdAt           DateTime         @default(now()) @map("created_at") @db.Timestamptz()
  updatedAt           DateTime         @updatedAt @map("updated_at") @db.Timestamptz()

  user             User               @relation(fields: [userId], references: [id], onDelete: Cascade)
  components       VehicleComponent[]
  odometerLogs     OdometerLog[]
  serviceRecords   ServiceRecord[]
  trips            Trip[]
  handoverSessions HandoverSession[]
  notificationLogs NotificationLog[]

  @@index([userId], map: "idx_vehicles_user")
  @@map("vehicles")
}

model ComponentTemplate {
  id                      String             @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  code                    String             @unique @db.VarChar(50)
  name                    String             @db.VarChar(100)
  category                String             @db.VarChar(60)
  zoneKey                 String             @map("zone_key") @db.VarChar(40)
  applicableTransmissions TransmissionType[] @map("applicable_transmissions")
  defaultKmInterval       Int                @map("default_km_interval")
  defaultDayInterval      Int                @map("default_day_interval")
  educationDesc           String             @map("education_desc")
  wearSymptoms            String?            @map("wear_symptoms")
  displayOrder            Int                @default(100) @map("display_order") @db.SmallInt

  vehicleComponents VehicleComponent[]

  @@map("component_templates")
}

model VehicleComponent {
  id              String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  vehicleId       String   @map("vehicle_id") @db.Uuid
  templateId      String?  @map("template_id") @db.Uuid
  customName      String   @map("custom_name") @db.VarChar(100)
  zoneKey         String   @map("zone_key") @db.VarChar(40)
  kmInterval      Int      @map("km_interval")
  dayInterval     Int      @map("day_interval")
  lastServiceOdo  Decimal  @map("last_service_odo") @db.Decimal(10, 1)
  lastServiceDate DateTime @default(now()) @map("last_service_date") @db.Date
  isActive        Boolean  @default(true) @map("is_active")
  notes           String?
  createdAt       DateTime @default(now()) @map("created_at") @db.Timestamptz()
  updatedAt       DateTime @updatedAt @map("updated_at") @db.Timestamptz()

  vehicle          Vehicle             @relation(fields: [vehicleId], references: [id], onDelete: Cascade)
  template         ComponentTemplate?  @relation(fields: [templateId], references: [id], onDelete: SetNull)
  serviceItems     ServiceRecordItem[]
  notificationLogs NotificationLog[]

  @@unique([vehicleId, templateId], map: "uq_vehicle_template")
  @@index([vehicleId, isActive], map: "idx_vc_vehicle_active")
  @@map("vehicle_components")
}

model OdometerLog {
  id            String         @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  vehicleId     String         @map("vehicle_id") @db.Uuid
  odometerValue Decimal        @map("odometer_value") @db.Decimal(10, 1)
  deltaKm       Decimal        @default(0) @map("delta_km") @db.Decimal(8, 1)
  source        OdometerSource
  ocrImageUrl   String?        @map("ocr_image_url")
  loggedAt      DateTime       @default(now()) @map("logged_at") @db.Timestamptz()

  vehicle Vehicle @relation(fields: [vehicleId], references: [id], onDelete: Cascade)

  @@index([vehicleId, loggedAt(sort: Desc)], map: "idx_odo_logs_vehicle_time")
  @@map("odometer_logs")
}

model Workshop {
  id                String                                @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  ownerUserId       String?                               @map("owner_user_id") @db.Uuid
  name              String                                @db.VarChar(150)
  slug              String                                @unique @db.VarChar(160)
  address           String
  city              String                                @db.VarChar(80)
  locationGeo       Unsupported("geography(Point, 4326)") @map("location_geo")
  phoneWa           String?                               @map("phone_wa") @db.VarChar(25)
  operatingHours    Json                                  @default("{}") @map("operating_hours")
  servicesOffered   String[]                              @default([]) @map("services_offered")
  isOfficialPartner Boolean                               @default(false) @map("is_official_partner")
  partnerExpiresAt  DateTime?                             @map("partner_expires_at") @db.Timestamptz()
  ratingAvg         Decimal                               @default(0.0) @map("rating_avg") @db.Decimal(2, 1)
  reviewCount       Int                                   @default(0) @map("review_count")
  createdAt         DateTime                              @default(now()) @map("created_at") @db.Timestamptz()
  updatedAt         DateTime                              @updatedAt @map("updated_at") @db.Timestamptz()

  owner            User?             @relation("WorkshopOwner", fields: [ownerUserId], references: [id], onDelete: SetNull)
  serviceRecords   ServiceRecord[]
  handoverSessions HandoverSession[]

  @@index([locationGeo], type: Gist, map: "idx_workshops_geo")
  @@index([isOfficialPartner], map: "idx_workshops_partner")
  @@map("workshops")
}

model ServiceRecord {
  id                   String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  vehicleId            String   @map("vehicle_id") @db.Uuid
  workshopId           String?  @map("workshop_id") @db.Uuid
  workshopNameSnapshot String?  @map("workshop_name_snapshot") @db.VarChar(150)
  serviceDate          DateTime @default(now()) @map("service_date") @db.Date
  odometerAtService    Decimal  @map("odometer_at_service") @db.Decimal(10, 1)
  totalCost            BigInt   @default(0) @map("total_cost")
  receiptUrl           String?  @map("receipt_url")
  isVerifiedPartner    Boolean  @default(false) @map("is_verified_partner")
  notes                String?
  createdAt            DateTime @default(now()) @map("created_at") @db.Timestamptz()
  updatedAt            DateTime @updatedAt @map("updated_at") @db.Timestamptz()

  vehicle          Vehicle             @relation(fields: [vehicleId], references: [id], onDelete: Cascade)
  workshop         Workshop?           @relation(fields: [workshopId], references: [id], onDelete: SetNull)
  items            ServiceRecordItem[]
  handoverSessions HandoverSession[]

  @@index([vehicleId, serviceDate(sort: Desc)], map: "idx_service_records_vehicle_date")
  @@index([workshopId], map: "idx_service_records_workshop")
  @@map("service_records")
}

model ServiceRecordItem {
  id                    String        @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  serviceRecordId       String        @map("service_record_id") @db.Uuid
  vehicleComponentId    String?       @map("vehicle_component_id") @db.Uuid
  componentNameSnapshot String        @map("component_name_snapshot") @db.VarChar(100)
  action                ServiceAction @default(replace)
  partBrand             String?       @map("part_brand") @db.VarChar(100)
  itemCost              BigInt        @default(0) @map("item_cost")

  serviceRecord    ServiceRecord     @relation(fields: [serviceRecordId], references: [id], onDelete: Cascade)
  vehicleComponent VehicleComponent? @relation(fields: [vehicleComponentId], references: [id], onDelete: SetNull)

  @@index([serviceRecordId], map: "idx_sri_record")
  @@index([vehicleComponentId], map: "idx_sri_component")
  @@map("service_record_items")
}

model Trip {
  id               String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  vehicleId        String   @map("vehicle_id") @db.Uuid
  title            String?  @db.VarChar(120)
  distanceKm       Decimal  @map("distance_km") @db.Decimal(8, 2)
  durationSec      Int      @map("duration_sec")
  topSpeedKmh      Decimal? @map("top_speed_kmh") @db.Decimal(5, 1)
  avgSpeedKmh      Decimal? @map("avg_speed_kmh") @db.Decimal(5, 1)
  routeGeojson     Json?    @map("route_geojson")
  wearSnapshotJson Json     @default("[]") @map("wear_snapshot_json")
  startedAt        DateTime @map("started_at") @db.Timestamptz()
  endedAt          DateTime @map("ended_at") @db.Timestamptz()
  createdAt        DateTime @default(now()) @map("created_at") @db.Timestamptz()

  vehicle Vehicle @relation(fields: [vehicleId], references: [id], onDelete: Cascade)

  @@index([vehicleId, startedAt(sort: Desc)], map: "idx_trips_vehicle_time")
  @@map("trips")
}

model HandoverSession {
  id              String         @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  token           String         @unique @db.VarChar(64)
  workshopId      String         @map("workshop_id") @db.Uuid
  vehicleId       String?        @map("vehicle_id") @db.Uuid
  riderUserId     String?        @map("rider_user_id") @db.Uuid
  serviceRecordId String?        @map("service_record_id") @db.Uuid
  status          HandoverStatus @default(pending)
  expiresAt       DateTime       @map("expires_at") @db.Timestamptz()
  connectedAt     DateTime?      @map("connected_at") @db.Timestamptz()
  completedAt     DateTime?      @map("completed_at") @db.Timestamptz()
  createdAt       DateTime       @default(now()) @map("created_at") @db.Timestamptz()

  workshop      Workshop       @relation(fields: [workshopId], references: [id], onDelete: Cascade)
  vehicle       Vehicle?       @relation(fields: [vehicleId], references: [id], onDelete: SetNull)
  rider         User?          @relation("RiderHandovers", fields: [riderUserId], references: [id], onDelete: SetNull)
  serviceRecord ServiceRecord? @relation(fields: [serviceRecordId], references: [id], onDelete: SetNull)

  @@index([workshopId, status], map: "idx_handover_workshop_status")
  @@index([expiresAt], map: "idx_handover_expires")
  @@map("handover_sessions")
}

model NotificationLog {
  id                 String              @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  userId             String              @map("user_id") @db.Uuid
  vehicleId          String              @map("vehicle_id") @db.Uuid
  vehicleComponentId String              @map("vehicle_component_id") @db.Uuid
  channel            NotificationChannel
  thresholdType      HealthThreshold     @map("threshold_type")
  lastServiceRefDate DateTime            @map("last_service_ref_date") @db.Date
  sentAt             DateTime            @default(now()) @map("sent_at") @db.Timestamptz()

  user             User             @relation(fields: [userId], references: [id], onDelete: Cascade)
  vehicle          Vehicle          @relation(fields: [vehicleId], references: [id], onDelete: Cascade)
  vehicleComponent VehicleComponent @relation(fields: [vehicleComponentId], references: [id], onDelete: Cascade)

  @@unique([vehicleComponentId, channel, thresholdType, lastServiceRefDate], map: "uq_notif_once_per_cycle")
  @@map("notification_logs")
}
```