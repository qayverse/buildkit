-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "WorkspaceStatus" AS ENUM ('active', 'suspended', 'deleting');

-- CreateEnum
CREATE TYPE "MembershipRole" AS ENUM ('owner', 'admin', 'editor', 'analyst');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('active', 'disabled');

-- CreateEnum
CREATE TYPE "DiscoverySessionStatus" AS ENUM ('in_progress', 'completed', 'abandoned');

-- CreateEnum
CREATE TYPE "WidgetStatus" AS ENUM ('draft', 'published', 'archived');

-- CreateEnum
CREATE TYPE "PlanTier" AS ENUM ('free', 'creator', 'business', 'agency', 'white_label');

-- CreateEnum
CREATE TYPE "AnalyticsEventType" AS ENUM ('view', 'start', 'calculate', 'submit');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "display_name" TEXT,
    "disabled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspaces" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "status" "WorkspaceStatus" NOT NULL DEFAULT 'active',
    "plan_tier" "PlanTier" NOT NULL DEFAULT 'free',
    "deletion_requested_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "MembershipRole" NOT NULL,
    "status" "MembershipStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_profiles" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "legal_name" TEXT NOT NULL,
    "industry_id" TEXT,
    "country_code" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "profile" JSONB NOT NULL DEFAULT '{}',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "business_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "discovery_sessions" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "status" "DiscoverySessionStatus" NOT NULL DEFAULT 'in_progress',
    "industry_id" TEXT,
    "graph_version" TEXT NOT NULL DEFAULT '2026-12-v1',
    "answers" JSONB NOT NULL DEFAULT '{}',
    "recommended_template_id" TEXT,
    "rate_card_upload_requested" BOOLEAN NOT NULL DEFAULT false,
    "completed_widget_id" UUID,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "discovery_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "widgets" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "template_version" TEXT NOT NULL,
    "status" "WidgetStatus" NOT NULL DEFAULT 'draft',
    "published_version_id" UUID,
    "allowed_embed_origins" JSONB NOT NULL DEFAULT '[]',
    "config" JSONB NOT NULL DEFAULT '{}',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "widgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "widget_versions" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "widget_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "checksum" TEXT NOT NULL,
    "config" JSONB NOT NULL DEFAULT '{}',
    "created_by_user_id" UUID NOT NULL,
    "approved_by_user_id" UUID,
    "approved_at" TIMESTAMPTZ(6),
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "widget_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "preview_tokens" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "widget_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "preview_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_approval_requests" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "widget_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "version_checksum" TEXT NOT NULL,
    "invited_email" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "terms_version" TEXT NOT NULL DEFAULT '2026-12-v1',
    "accepted_by_email" TEXT,
    "accepted_at" TIMESTAMPTZ(6),
    "notes" TEXT,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "client_approval_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "template_favorites" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "template_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "template_favorites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_cards" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "current_version" INTEGER NOT NULL DEFAULT 0,
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rate_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_card_versions" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "rate_card_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending_review',
    "source_filename" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "checksum" TEXT NOT NULL,
    "extracted_rates" JSONB NOT NULL DEFAULT '[]',
    "confidence_flags" JSONB NOT NULL DEFAULT '[]',
    "confirmed_by_user_id" UUID,
    "confirmed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rate_card_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_upload_jobs" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "rate_card_id" UUID NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "filename" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "storage_key" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending_upload',
    "error_message" TEXT,
    "extracted_version_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "document_upload_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_usage_events" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "credits_used" INTEGER NOT NULL DEFAULT 1,
    "model" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'succeeded',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_usage_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_events" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "summary" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workspace_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analytics_events" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "widget_id" UUID NOT NULL,
    "event_type" "AnalyticsEventType" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "analytics_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leads" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "widget_id" UUID NOT NULL,
    "version_id" UUID,
    "version_checksum" TEXT,
    "idempotency_key" TEXT,
    "name" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'new',
    "inputs" JSONB NOT NULL DEFAULT '{}',
    "quote_total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "locale" TEXT NOT NULL DEFAULT 'en',
    "breakdown" JSONB NOT NULL DEFAULT '[]',
    "accepted_addon_ids" JSONB NOT NULL DEFAULT '[]',
    "declined_addon_ids" JSONB NOT NULL DEFAULT '[]',
    "consent_version" TEXT NOT NULL DEFAULT '2026-12-v1',
    "consented_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receipt_code" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "workspaces_slug_key" ON "workspaces"("slug");

-- CreateIndex
CREATE INDEX "memberships_workspace_id_id_idx" ON "memberships"("workspace_id", "id");

-- CreateIndex
CREATE INDEX "memberships_user_id_idx" ON "memberships"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "memberships_workspace_id_user_id_key" ON "memberships"("workspace_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "memberships_workspace_id_id_key" ON "memberships"("workspace_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "business_profiles_workspace_id_key" ON "business_profiles"("workspace_id");

-- CreateIndex
CREATE INDEX "business_profiles_workspace_id_id_idx" ON "business_profiles"("workspace_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "business_profiles_workspace_id_id_key" ON "business_profiles"("workspace_id", "id");

-- CreateIndex
CREATE INDEX "discovery_sessions_workspace_id_status_idx" ON "discovery_sessions"("workspace_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "discovery_sessions_workspace_id_id_key" ON "discovery_sessions"("workspace_id", "id");

-- CreateIndex
CREATE INDEX "widgets_workspace_id_status_idx" ON "widgets"("workspace_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "widgets_workspace_id_id_key" ON "widgets"("workspace_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "widgets_workspace_id_slug_key" ON "widgets"("workspace_id", "slug");

-- CreateIndex
CREATE INDEX "widget_versions_workspace_id_widget_id_idx" ON "widget_versions"("workspace_id", "widget_id");

-- CreateIndex
CREATE UNIQUE INDEX "widget_versions_widget_id_version_number_key" ON "widget_versions"("widget_id", "version_number");

-- CreateIndex
CREATE UNIQUE INDEX "preview_tokens_token_hash_key" ON "preview_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "preview_tokens_workspace_id_widget_id_idx" ON "preview_tokens"("workspace_id", "widget_id");

-- CreateIndex
CREATE UNIQUE INDEX "client_approval_requests_token_hash_key" ON "client_approval_requests"("token_hash");

-- CreateIndex
CREATE INDEX "client_approval_requests_workspace_id_widget_id_idx" ON "client_approval_requests"("workspace_id", "widget_id");

-- CreateIndex
CREATE INDEX "template_favorites_workspace_id_user_id_idx" ON "template_favorites"("workspace_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "template_favorites_workspace_id_user_id_template_id_key" ON "template_favorites"("workspace_id", "user_id", "template_id");

-- CreateIndex
CREATE INDEX "rate_cards_workspace_id_updated_at_idx" ON "rate_cards"("workspace_id", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "rate_cards_workspace_id_id_key" ON "rate_cards"("workspace_id", "id");

-- CreateIndex
CREATE INDEX "rate_card_versions_workspace_id_rate_card_id_idx" ON "rate_card_versions"("workspace_id", "rate_card_id");

-- CreateIndex
CREATE UNIQUE INDEX "rate_card_versions_rate_card_id_version_number_key" ON "rate_card_versions"("rate_card_id", "version_number");

-- CreateIndex
CREATE INDEX "document_upload_jobs_workspace_id_status_idx" ON "document_upload_jobs"("workspace_id", "status");

-- CreateIndex
CREATE INDEX "ai_usage_events_workspace_id_created_at_idx" ON "ai_usage_events"("workspace_id", "created_at");

-- CreateIndex
CREATE INDEX "workspace_events_workspace_id_created_at_idx" ON "workspace_events"("workspace_id", "created_at");

-- CreateIndex
CREATE INDEX "analytics_events_workspace_id_event_type_created_at_idx" ON "analytics_events"("workspace_id", "event_type", "created_at");

-- CreateIndex
CREATE INDEX "analytics_events_workspace_id_widget_id_created_at_idx" ON "analytics_events"("workspace_id", "widget_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "leads_receipt_code_key" ON "leads"("receipt_code");

-- CreateIndex
CREATE INDEX "leads_workspace_id_created_at_idx" ON "leads"("workspace_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "leads_workspace_id_idempotency_key_key" ON "leads"("workspace_id", "idempotency_key");

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_profiles" ADD CONSTRAINT "business_profiles_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discovery_sessions" ADD CONSTRAINT "discovery_sessions_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "widgets" ADD CONSTRAINT "widgets_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "widget_versions" ADD CONSTRAINT "widget_versions_workspace_id_widget_id_fkey" FOREIGN KEY ("workspace_id", "widget_id") REFERENCES "widgets"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_favorites" ADD CONSTRAINT "template_favorites_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_cards" ADD CONSTRAINT "rate_cards_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_card_versions" ADD CONSTRAINT "rate_card_versions_workspace_id_rate_card_id_fkey" FOREIGN KEY ("workspace_id", "rate_card_id") REFERENCES "rate_cards"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_upload_jobs" ADD CONSTRAINT "document_upload_jobs_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_usage_events" ADD CONSTRAINT "ai_usage_events_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_events" ADD CONSTRAINT "workspace_events_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analytics_events" ADD CONSTRAINT "analytics_events_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
