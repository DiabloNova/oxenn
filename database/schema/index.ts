import {
  pgTable,
  foreignKey,
  uuid,
  text,
  integer,
  doublePrecision,
  timestamp,
  boolean,
  jsonb,
  customType,
  primaryKey,
  uniqueIndex,
  index,
  check,
  bigint,
  pgPolicy
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organizations } from "./organization-table";
import { users } from "./users";
export { organizations, users };
export * from "./user-profile";

// Custom vector type for pgvector
const vector = customType<{ data: number[] }>({
  dataType() {
    return "vector(768)";
  },
});

// Helper for default gen_random_uuid()
const defaultUuid = sql`gen_random_uuid()`;
const defaultNow = sql`NOW()`;

// RLS Policy Helper for tenant isolation based on organization_id / tenant_id
function tenantPolicy(colName: "organization_id" | "tenant_id" = "organization_id") {
  return [
    pgPolicy(`select_${colName}_isolation_policy`, {
      for: "select",
      using: sql`${sql.identifier(colName)} = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`
    }),
    pgPolicy(`insert_${colName}_isolation_policy`, {
      for: "insert",
      withCheck: sql`${sql.identifier(colName)} = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`
    }),
    pgPolicy(`update_${colName}_isolation_policy`, {
      for: "update",
      using: sql`${sql.identifier(colName)} = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`,
      withCheck: sql`${sql.identifier(colName)} = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`
    }),
    pgPolicy(`delete_${colName}_isolation_policy`, {
      for: "delete",
      using: sql`${sql.identifier(colName)} = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`
    })
  ];
}

function textTenantPolicy() {
  return [
    pgPolicy(`crawl_tenant_policy`, {
      for: "all",
      using: sql`tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')`,
      withCheck: sql`tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')`
    })
  ];
}

// ==========================================
// 1. ORGANIZATIONS
// ==========================================



// 1.1 USERS & MEMBERSHIPS (WORKSPACE MODEL)
// ==========================================
import { AnyPgColumn } from "drizzle-orm/pg-core";

export const emailVerificationTokens = pgTable("email_verification_tokens", {
  id: uuid("id").primaryKey().default(defaultUuid),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
});

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: uuid("id").primaryKey().default(defaultUuid),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().default(defaultUuid),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  workspaceId: uuid("workspace_id").references(() => organizations.id),
  roleSnapshot: text("role_snapshot"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  replacedBy: uuid("replaced_by").references((): AnyPgColumn => sessions.id),
  userAgent: text("user_agent"),
  ip: text("ip"),
});

export const userCredentials = pgTable("user_credentials", {
  id: uuid("id").primaryKey().default(defaultUuid),
  userId: text("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  passwordHash: text("password_hash").notNull(),
  algorithm: text("algorithm").notNull().default('scrypt'),
  params: jsonb("params").notNull(),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
});

export const authRateLimits = pgTable("auth_rate_limits", {
  endpoint: text("endpoint").notNull(),
  bucketKey: text("bucket_key").notNull(),
  attempts: integer("attempts").notNull().default(1),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [
  primaryKey({ columns: [table.endpoint, table.bucketKey] }),
  index("idx_auth_rate_limits_expires").on(table.expiresAt)
]);

export const organizationMembers = pgTable("organization_members", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: text("role").notNull(), // super_admin, workspace_admin, viewer
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  uniqueIndex("idx_org_members_user_org").on(table.organizationId, table.userId),
  index("idx_org_members_user_id").on(table.userId),
  ...tenantPolicy("organization_id")
]);

export const organizationInvitations = pgTable("organization_invitations", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role").notNull(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("pending"), // pending, accepted, expired, revoked
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  index("idx_org_invitations_email").on(table.email),
  index("idx_org_invitations_token").on(table.tokenHash),
  ...tenantPolicy("organization_id")
]);

// ==========================================
// FROZEN-LEGACY: roles and permissions tables are no longer used for authorization decisions.
// The source of truth for authorization is organization_members.role.
export const roles = pgTable("roles", {
  id: uuid("id").primaryKey().default(defaultUuid),
  name: text("name").notNull().unique(),
  hierarchyRank: integer("hierarchy_rank").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  index("idx_roles_name").on(table.name),
]);

// FROZEN-LEGACY: roles and permissions tables are no longer used for authorization decisions.
// The source of truth for authorization is organization_members.role.
export const permissions = pgTable("permissions", {
  id: uuid("id").primaryKey().default(defaultUuid),
  roleId: uuid("role_id").notNull().references(() => roles.id, { onDelete: "cascade" }),
  permissionKey: text("permission_key").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  index("idx_permissions_role_id").on(table.roleId),
]);

export const adminUsers = pgTable("admin_users", {
  id: uuid("id").primaryKey().default(defaultUuid),
  email: text("email").notNull().unique(),
  fullName: text("full_name").notNull(),
  roleId: uuid("role_id").notNull().references(() => roles.id, { onDelete: "restrict" }),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
}, (table) => [
  index("idx_admin_users_email").on(table.email),
  index("idx_admin_users_deleted_at").on(table.deletedAt).where(sql`deleted_at IS NULL`),
]);

export const auditRecords = pgTable("audit_records", {
  id: uuid("id").primaryKey().default(defaultUuid),
  timestamp: timestamp("timestamp", { withTimezone: true }).notNull().default(defaultNow),
  actorId: text("actor_id").notNull(),
  actorEmail: text("actor_email").notNull(),
  actorRole: text("actor_role").notNull(),
  action: text("action").notNull(),
  resourceType: text("resource_type").notNull(),
  resourceId: text("resource_id").notNull(),
  ipAddress: text("ip_address").notNull(),
  userAgent: text("user_agent").notNull(),
  payloadBefore: text("payload_before"),
  payloadAfter: text("payload_after"),
  status: text("status").notNull(),
  errorDetails: text("error_details"),
}, (table) => [
  index("idx_audit_records_actor").on(table.actorId),
  index("idx_audit_records_resource").on(table.resourceType, table.resourceId),
  index("idx_audit_records_timestamp").on(table.timestamp),
]);

export const featureFlags = pgTable("feature_flags", {
  id: uuid("id").primaryKey().default(defaultUuid),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  isEnabledGlobally: boolean("is_enabled_globally").notNull().default(false),
  tenantOverrides: text("tenant_overrides").notNull().default("{}"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  index("idx_feature_flags_key").on(table.key),
]);

export const systemConfigurations = pgTable("system_configurations", {
  id: uuid("id").primaryKey().default(defaultUuid),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
  category: text("category").notNull(),
  isEncrypted: boolean("is_encrypted").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  index("idx_system_configurations_key").on(table.key),
]);

export const tenantQuotas = pgTable("tenant_quotas", {
  id: uuid("id").primaryKey().default(defaultUuid),
  tenantId: uuid("tenant_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  maxUsers: integer("max_users").notNull(),
  maxBrands: integer("max_brands").notNull(),
  maxPrompts: integer("max_prompts").notNull(),
  maxObservationsPerMonth: integer("max_observations_per_month").notNull(),
  maxCrawlJobsPerDay: integer("max_crawl_jobs_per_day").notNull(),
  monthlyTokenLimit: integer("monthly_token_limit").notNull(),
  monthlyCostLimitUsd: integer("monthly_cost_limit_usd").notNull(),
  usedObservationsThisMonth: integer("used_observations_this_month").notNull().default(0),
  usedTokensThisMonth: integer("used_tokens_this_month").notNull().default(0),
  usedCrawlJobsToday: integer("used_crawl_jobs_today").notNull().default(0),
  creditsBalance: integer("credits_balance").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  index("idx_tenant_quotas_tenant").on(table.tenantId),
  ...tenantPolicy("tenant_id")
]);

export const creditTransactions = pgTable("credit_transactions", {
  id: uuid("id").primaryKey().default(defaultUuid),
  tenantId: uuid("tenant_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  amount: integer("amount").notNull(),
  transactionType: text("transaction_type").notNull(), // allocation, consumption, refund
  description: text("description"),
  referenceId: text("reference_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  index("idx_credit_transactions_tenant").on(table.tenantId),
  ...tenantPolicy("tenant_id")
]);

export const tenantSubscriptions = pgTable("tenant_subscriptions", {
  id: uuid("id").primaryKey().default(defaultUuid),
  tenantId: uuid("tenant_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  plan: text("plan").notNull(),
  status: text("status").notNull(),
  billingCycle: text("billing_cycle").notNull(),
  startDate: timestamp("start_date", { withTimezone: true }).notNull(),
  endDate: timestamp("end_date", { withTimezone: true }).notNull(),
  priceAmount: integer("price_amount").notNull(),
  currency: text("currency").notNull().default("USD"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  index("idx_tenant_subscriptions_tenant").on(table.tenantId),
  ...tenantPolicy("tenant_id")
]);

export const aiProviderConfigs = pgTable("ai_provider_configs", {
  id: uuid("id").primaryKey().default(defaultUuid),
  providerName: text("provider_name").notNull(),
  endpointUrl: text("endpoint_url").notNull(),
  apiKeyMasked: text("api_key_masked").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  failoverProviderId: uuid("failover_provider_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  index("idx_ai_provider_configs_active").on(table.isActive),
]);

// ==========================================
// 3. BRANDS & ENTITIES
// ==========================================
export const brands = pgTable("brands", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  canonicalDomain: text("canonical_domain").notNull(),
  aliases: text("aliases").array().notNull().default(sql`'{}'::text[]`),
  industry: text("industry"),
  targetMarkets: text("target_markets").array().notNull().default(sql`'{}'::text[]`),
  properties: jsonb("properties").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
  createdBy: text("created_by").notNull().default("system"),
  updatedBy: text("updated_by").notNull().default("system"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
}, (table) => [
  index("idx_brands_organization").on(table.organizationId),
  uniqueIndex("idx_brands_organization_unique").on(table.organizationId),
  index("idx_brands_domain").on(table.canonicalDomain),
  uniqueIndex("idx_brands_id_organization_id_fk").on(table.id, table.organizationId),
  ...tenantPolicy("organization_id")
]);

export const entities = pgTable("entities", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  entityType: text("entity_type").notNull(),
  description: text("description"),
  properties: jsonb("properties").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
  createdBy: text("created_by").notNull().default("system"),
  updatedBy: text("updated_by").notNull().default("system"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
}, (table) => [
  index("idx_entities_organization").on(table.organizationId),
  uniqueIndex("idx_entities_id_organization_id_fk").on(table.id, table.organizationId),
  index("idx_entities_type").on(table.entityType),
  ...tenantPolicy("organization_id")
]);

export const entityRelationships = pgTable("entity_relationships", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  sourceEntityId: uuid("source_entity_id").notNull(),
  targetEntityId: uuid("target_entity_id").notNull(),
  relationshipType: text("relationship_type").notNull(),
  weight: doublePrecision("weight").notNull().default(1.0),
  properties: jsonb("properties").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
  createdBy: text("created_by").notNull().default("system"),
  updatedBy: text("updated_by").notNull().default("system"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
}, (table) => [
  index("idx_entity_relationships_org").on(table.organizationId),
  index("idx_entity_relationships_source").on(table.sourceEntityId),
  index("idx_entity_relationships_target").on(table.targetEntityId),
  index("idx_entity_relationships_source_org").on(table.sourceEntityId, table.organizationId),
  index("idx_entity_relationships_target_org").on(table.targetEntityId, table.organizationId),
  uniqueIndex("idx_entity_relationships_active_unique").on(
    table.organizationId, table.sourceEntityId, table.targetEntityId, table.relationshipType
  ).where(sql`deleted_at IS NULL`),
  foreignKey({
    name: "entity_relationships_source_entity_id_org_id_fkey",
    columns: [table.sourceEntityId, table.organizationId],
    foreignColumns: [entities.id, entities.organizationId]
  }).onDelete("cascade"),
  foreignKey({
    name: "entity_relationships_target_entity_id_org_id_fkey",
    columns: [table.targetEntityId, table.organizationId],
    foreignColumns: [entities.id, entities.organizationId]
  }).onDelete("cascade"),
  ...tenantPolicy("organization_id")
]);

export const brandEntityAssociations = pgTable("brand_entity_associations", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  brandId: uuid("brand_id").notNull(),
  entityId: uuid("entity_id").notNull(),
  relationshipType: text("relationship_type").notNull(),
  weight: doublePrecision("weight").notNull().default(1.0),
  properties: jsonb("properties").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
  createdBy: text("created_by").notNull().default("system"),
  updatedBy: text("updated_by").notNull().default("system"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
}, (table) => [
  index("idx_brand_entity_associations_org").on(table.organizationId),
  index("idx_brand_entity_associations_brand_org").on(table.brandId, table.organizationId),
  index("idx_brand_entity_associations_entity_org").on(table.entityId, table.organizationId),
  uniqueIndex("idx_brand_entity_associations_active_unique").on(
    table.organizationId, table.brandId, table.entityId, table.relationshipType
  ).where(sql`deleted_at IS NULL`),
  foreignKey({
    name: "brand_entity_associations_brand_id_org_id_fkey",
    columns: [table.brandId, table.organizationId],
    foreignColumns: [brands.id, brands.organizationId]
  }).onDelete("cascade"),
  foreignKey({
    name: "brand_entity_associations_entity_id_org_id_fkey",
    columns: [table.entityId, table.organizationId],
    foreignColumns: [entities.id, entities.organizationId]
  }).onDelete("cascade"),
  ...tenantPolicy("organization_id")
]);

// ==========================================
// 4. UNIFIED INTELLIGENCE & WEBSITE DOMAIN
// ==========================================
export const websites = pgTable("websites", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  domain: text("domain").notNull(),
  normalizedUrl: text("normalized_url").notNull(),
  status: text("status").notNull().default("active"),
  cmsType: text("cms_type"),
  lastCrawledAt: timestamp("last_crawled_at", { withTimezone: true }),
  lastAnalyzedAt: timestamp("last_analyzed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
  createdBy: text("created_by").notNull().default("system"),
  updatedBy: text("updated_by").notNull().default("system"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
}, (table) => [
  index("idx_websites_organization").on(table.organizationId),
  uniqueIndex("idx_websites_domain_org").on(table.organizationId, table.domain).where(sql`deleted_at IS NULL`),
  ...tenantPolicy("organization_id")
]);

export const pages = pgTable("pages", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  websiteId: uuid("website_id").notNull().references(() => websites.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  normalizedUrl: text("normalized_url").notNull(),
  path: text("path").notNull(),
  title: text("title"),
  metaDescription: text("meta_description"),
  httpStatus: integer("http_status").notNull().default(200),
  contentType: text("content_type"),
  contentHash: text("content_hash"),
  wordCount: integer("word_count").notNull().default(0),
  canonicalUrl: text("canonical_url"),
  robotsDirectives: text("robots_directives").array().notNull().default(sql`'{}'::text[]`),
  inlinkCount: integer("inlink_count").notNull().default(0),
  outlinkCount: integer("outlink_count").notNull().default(0),
  lastCrawledAt: timestamp("last_crawled_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
  createdBy: text("created_by").notNull().default("system"),
  updatedBy: text("updated_by").notNull().default("system"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
}, (table) => [
  index("idx_pages_organization").on(table.organizationId),
  index("idx_pages_website").on(table.websiteId),
  uniqueIndex("idx_pages_id_organization_id_fk").on(table.id, table.organizationId),
  uniqueIndex("idx_pages_url_org").on(table.organizationId, table.normalizedUrl).where(sql`deleted_at IS NULL`),
  ...tenantPolicy("organization_id")
]);

export const keywords = pgTable("keywords", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  term: text("term").notNull(),
  normalizedTerm: text("normalized_term").notNull(),
  language: text("language").notNull().default("en"),
  intent: text("intent"),
  searchVolume: integer("search_volume"),
  cpc: doublePrecision("cpc"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
  createdBy: text("created_by").notNull().default("system"),
  updatedBy: text("updated_by").notNull().default("system"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
}, (table) => [
  index("idx_keywords_organization").on(table.organizationId),
  uniqueIndex("idx_keywords_id_organization_id_fk").on(table.id, table.organizationId),
  uniqueIndex("idx_keywords_term_org").on(table.organizationId, table.normalizedTerm).where(sql`deleted_at IS NULL`),
  ...tenantPolicy("organization_id")
]);

export const topics = pgTable("topics", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  language: text("language").notNull().default("en"),
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle self-referencing foreign key */
  parentTopicId: uuid("parent_topic_id").references((): any => topics.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
  createdBy: text("created_by").notNull().default("system"),
  updatedBy: text("updated_by").notNull().default("system"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
}, (table) => [
  index("idx_topics_organization").on(table.organizationId),
  uniqueIndex("idx_topics_id_organization_id_fk").on(table.id, table.organizationId),
  uniqueIndex("idx_topics_name_org").on(table.organizationId, table.name).where(sql`deleted_at IS NULL`),
  ...tenantPolicy("organization_id")
]);

export const competitors = pgTable("competitors", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  domain: text("domain").notNull(),
  normalizedUrl: text("normalized_url").notNull(),
  isDirect: boolean("is_direct").notNull().default(true),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
  createdBy: text("created_by").notNull().default("system"),
  updatedBy: text("updated_by").notNull().default("system"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
}, (table) => [
  index("idx_competitors_organization").on(table.organizationId),
  uniqueIndex("idx_competitors_domain_org").on(table.organizationId, table.domain).where(sql`deleted_at IS NULL`),
  ...tenantPolicy("organization_id")
]);

export const historicalMetrics = pgTable("historical_metrics", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  entityType: text("entity_type").notNull(),
  entityId: uuid("entity_id").notNull(),
  metricName: text("metric_name").notNull(),
  metricValue: doublePrecision("metric_value").notNull(),
  dimensions: jsonb("dimensions").notNull().default({}),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().default(defaultNow),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  index("idx_historical_metrics_lookup").on(table.organizationId, table.entityType, table.entityId, table.metricName),
  index("idx_historical_metrics_time").on(table.recordedAt),
  ...tenantPolicy("organization_id")
]);

export const pagesKeywords = pgTable("pages_keywords", {
  pageId: uuid("page_id").notNull(),
  keywordId: uuid("keyword_id").notNull(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  isPrimary: boolean("is_primary").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  primaryKey({ columns: [table.pageId, table.keywordId] }),
  index("idx_pages_keywords_org").on(table.organizationId),
  index("idx_pages_keywords_page_id_org_id_fk").on(table.pageId, table.organizationId),
  index("idx_pages_keywords_keyword_id_org_id_fk").on(table.keywordId, table.organizationId),
  foreignKey({ name: "pages_keywords_page_id_org_id_fkey", columns: [table.pageId, table.organizationId], foreignColumns: [pages.id, pages.organizationId] }).onDelete("cascade"),
  foreignKey({ name: "pages_keywords_keyword_id_org_id_fkey", columns: [table.keywordId, table.organizationId], foreignColumns: [keywords.id, keywords.organizationId] }).onDelete("cascade"),
  ...tenantPolicy("organization_id"),
]);

export const pagesTopics = pgTable("pages_topics", {
  pageId: uuid("page_id").notNull(),
  topicId: uuid("topic_id").notNull(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  score: doublePrecision("score").notNull().default(1.0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  primaryKey({ columns: [table.pageId, table.topicId] }),
  index("idx_pages_topics_org").on(table.organizationId),
  index("idx_pages_topics_page_id_org_id_fk").on(table.pageId, table.organizationId),
  index("idx_pages_topics_topic_id_org_id_fk").on(table.topicId, table.organizationId),
  foreignKey({ name: "pages_topics_page_id_org_id_fkey", columns: [table.pageId, table.organizationId], foreignColumns: [pages.id, pages.organizationId] }).onDelete("cascade"),
  foreignKey({ name: "pages_topics_topic_id_org_id_fkey", columns: [table.topicId, table.organizationId], foreignColumns: [topics.id, topics.organizationId] }).onDelete("cascade"),
  ...tenantPolicy("organization_id"),
]);

export const pagesEntities = pgTable("pages_entities", {
  pageId: uuid("page_id").notNull(),
  entityId: uuid("entity_id").notNull(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  salience: doublePrecision("salience").notNull().default(1.0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  primaryKey({ columns: [table.pageId, table.entityId] }),
  index("idx_pages_entities_org").on(table.organizationId),
  index("idx_pages_entities_page_id_org_id_fk").on(table.pageId, table.organizationId),
  index("idx_pages_entities_entity_id_org_id_fk").on(table.entityId, table.organizationId),
  foreignKey({ name: "pages_entities_page_id_org_id_fkey", columns: [table.pageId, table.organizationId], foreignColumns: [pages.id, pages.organizationId] }).onDelete("cascade"),
  foreignKey({ name: "pages_entities_entity_id_org_id_fkey", columns: [table.entityId, table.organizationId], foreignColumns: [entities.id, entities.organizationId] }).onDelete("cascade"),
  ...tenantPolicy("organization_id"),
]);

export const keywordsTopics = pgTable("keywords_topics", {
  keywordId: uuid("keyword_id").notNull(),
  topicId: uuid("topic_id").notNull(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  primaryKey({ columns: [table.keywordId, table.topicId] }),
  index("idx_keywords_topics_org").on(table.organizationId),
  index("idx_keywords_topics_keyword_id_org_id_fk").on(table.keywordId, table.organizationId),
  index("idx_keywords_topics_topic_id_org_id_fk").on(table.topicId, table.organizationId),
  foreignKey({ name: "keywords_topics_keyword_id_org_id_fkey", columns: [table.keywordId, table.organizationId], foreignColumns: [keywords.id, keywords.organizationId] }).onDelete("cascade"),
  foreignKey({ name: "keywords_topics_topic_id_org_id_fkey", columns: [table.topicId, table.organizationId], foreignColumns: [topics.id, topics.organizationId] }).onDelete("cascade"),
  ...tenantPolicy("organization_id"),
]);

export const topicsEntities = pgTable("topics_entities", {
  topicId: uuid("topic_id").notNull(),
  entityId: uuid("entity_id").notNull(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  primaryKey({ columns: [table.topicId, table.entityId] }),
  index("idx_topics_entities_org").on(table.organizationId),
  index("idx_topics_entities_topic_id_org_id_fk").on(table.topicId, table.organizationId),
  index("idx_topics_entities_entity_id_org_id_fk").on(table.entityId, table.organizationId),
  foreignKey({ name: "topics_entities_topic_id_org_id_fkey", columns: [table.topicId, table.organizationId], foreignColumns: [topics.id, topics.organizationId] }).onDelete("cascade"),
  foreignKey({ name: "topics_entities_entity_id_org_id_fkey", columns: [table.entityId, table.organizationId], foreignColumns: [entities.id, entities.organizationId] }).onDelete("cascade"),
  ...tenantPolicy("organization_id"),
]);

// ==========================================
// 5. DIAGNOSTICS
// ==========================================
export const diagnosticFindings = pgTable("diagnostic_findings", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  domain: text("domain").notNull(),
  findingType: text("finding_type").notNull(),
  severity: text("severity").notNull(),
  confidence: doublePrecision("confidence").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  evidence: jsonb("evidence").notNull().default({}),
  recommendation: text("recommendation").notNull(),
  impactScore: integer("impact_score").notNull().default(0),
  status: text("status").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  index("idx_diagnostic_findings_org").on(table.organizationId),
  index("idx_diagnostic_findings_domain").on(table.domain),
  index("idx_diagnostic_findings_status").on(table.status),
  ...tenantPolicy("organization_id")
]);

export const diagnosticFindingRelationships = pgTable("diagnostic_finding_relationships", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  parentFindingId: uuid("parent_finding_id").notNull().references(() => diagnosticFindings.id, { onDelete: "cascade" }),
  childFindingId: uuid("child_finding_id").notNull().references(() => diagnosticFindings.id, { onDelete: "cascade" }),
  relationshipType: text("relationship_type").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
}, (table) => [
  index("idx_diagnostic_rel_org").on(table.organizationId),
  index("idx_diagnostic_rel_parent").on(table.parentFindingId),
  index("idx_diagnostic_rel_child").on(table.childFindingId),
  ...tenantPolicy("organization_id")
]);

// ==========================================
// 6. PROMPTS & AI ENGINES
// ==========================================
export const aiEngines = pgTable("ai_engines", {
  id: uuid("id").primaryKey().default(defaultUuid),
  name: text("name").notNull(),
  provider: text("provider").notNull(),
  version: text("version").notNull(),
  capabilities: text("capabilities").array().notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
  createdBy: text("created_by").notNull().default("system"),
  updatedBy: text("updated_by").notNull().default("system"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  versionNum: integer("version_num").notNull().default(1),
});

export const prompts = pgTable("prompts", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  brandId: uuid("brand_id").notNull().references(() => brands.id, { onDelete: "cascade" }),
  queryText: text("query_text").notNull(),
  category: text("category").notNull(),
  buyingIntent: text("buying_intent").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
  createdBy: text("created_by").notNull().default("system"),
  updatedBy: text("updated_by").notNull().default("system"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
}, (table) => [
  index("idx_prompts_organization").on(table.organizationId),
  index("idx_prompts_brand").on(table.brandId),
  ...tenantPolicy("organization_id")
]);

export const promptDefinitions = pgTable("prompt_definitions", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  brandId: uuid("brand_id").notNull().references(() => brands.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  promptTemplate: text("prompt_template").notNull(),
  category: text("category").notNull(),
  intent: text("intent").notNull(),
  locale: text("locale").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  variables: jsonb("variables").notNull(),
  competitors: text("competitors").array().notNull(),
  tags: text("tags").array().notNull(),
  notes: text("notes"),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
  createdBy: text("created_by").notNull().default("system"),
  updatedBy: text("updated_by").notNull().default("system"),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  optVersion: integer("opt_version").notNull().default(1),
}, (table) => [
  index("idx_prompt_definitions_tenant").on(table.organizationId),
  ...tenantPolicy("organization_id")
]);

export const promptSchedules = pgTable("prompt_schedules", {
  id: uuid("id").primaryKey().default(defaultUuid),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  promptId: uuid("prompt_id").notNull().references(() => promptDefinitions.id, { onDelete: "cascade" }),
  enabled: boolean("enabled").notNull().default(true),
  cronExpression: text("cron_expression").notNull(),
  timezone: text("timezone").notNull().default("UTC"),
  nextExecutionAt: timestamp("next_execution_at", { withTimezone: true }),
  lastExecutionAt: timestamp("last_execution_at", { withTimezone: true }),
  status: text("status").notNull().default("IDLE"),
  failureReason: text("failure_reason"),
  scheduleVersion: integer("schedule_version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(defaultNow),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().default(defaultNow),
}, 
... (output truncated, full output saved to: /mnt/files/.composio/output/bash_stay_stdout.txt)
Run 'cat /mnt/files/.composio/output/bash_stay_stdout.txt' to view the full output, or use 'head -n 100 /mnt/files/.composio/output/bash_stay_stdout.txt' / 'tail -n 100 /mnt/files/.composio/output/bash_stay_stdout.txt' to view parts of it.