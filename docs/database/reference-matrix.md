# Database Reference Matrix

**Ownership rule:** Every table is classified by the explicit reviewed registry in scripts/database/table-ownership-registry.ts. Unknown tables fail closed; UNRESOLVED entries remain visibly unresolved and are never treated as Global. Only ORGANIZATION_SCOPED tables feed the generated tenant runtime inventory. RLS policy and migration coverage are evaluated independently.

**Verification boundary:** policy declarations and ENABLE/FORCE migration coverage are static checks against the Drizzle snapshot and checked-in migration journal. Runtime enforcement is not inferred here; it requires the PostgreSQL isolation suite.

## Table: `admin_users`

- **Ownership Scope:** WORKSPACE_GLOBAL
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (WORKSPACE_GLOBAL)
- **Migration Coverage:** Not applicable (WORKSPACE_GLOBAL)
- **Runtime Enforcement Verification:** Not applicable (WORKSPACE_GLOBAL)
- **Status:** `WIRED`
- **Consumers:** `src/features/admin/infrastructure/persistence/postgres/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `email` | `text` | ✅ | ❌ | NULL |
| `full_name` | `text` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `is_active` | `boolean` | ✅ | ❌ | `true` |
| `role_id` | `uuid` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `version` | `integer` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_admin_users_deleted_at` | `deleted_at` | `btree` | ❌ | `deleted_at IS NULL` |
| `idx_admin_users_email` | `email` | `btree` | ❌ | — |

### Unique Constraints

| Name | Columns | Nulls Not Distinct |
|---|---|---|
| `admin_users_email_unique` | `email` | ❌ |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `admin_users_role_id_roles_id_fk` | `role_id` | `roles` | `id` | restrict |

---

## Table: `aeo_analyses`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`, `tests/isolation/aeo-persistence-integrity.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `analysis_details` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `analyzer_version` | `text` | ❌ | ❌ | NULL |
| `answerability_score` | `integer` | ✅ | ❌ | NULL |
| `citation_readiness_score` | `integer` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `entity_coverage_score` | `integer` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `overall_aeo_score` | `integer` | ✅ | ❌ | NULL |
| `page_id` | `uuid` | ❌ | ❌ | NULL |
| `question_coverage_score` | `integer` | ✅ | ❌ | NULL |
| `scoring_version` | `text` | ❌ | ❌ | NULL |
| `semantic_coverage_score` | `integer` | ✅ | ❌ | NULL |
| `structured_answer_quality_score` | `integer` | ✅ | ❌ | NULL |
| `target_keyword` | `text` | ❌ | ❌ | NULL |
| `tenant_id` | `uuid` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `url` | `text` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_aeo_analyses_tenant` | `tenant_id` | `btree` | ❌ | — |
| `idx_aeo_analyses_tenant_page_versions` | `tenant_id, page_id, analyzer_version, scoring_version` | `btree` | ✅ | `page_id IS NOT NULL AND analyzer_version IS NOT NULL AND scoring_version IS NOT NULL` |
| `idx_aeo_analyses_url` | `url` | `btree` | ❌ | — |

### Unique Constraints

| Name | Columns | Nulls Not Distinct |
|---|---|---|
| `aeo_analyses_id_tenant_id_key` | `id, tenant_id` | ❌ |

### Check Constraints

| Name | Expression |
|---|---|
| `aeo_analyses_page_versions_check` | `page_id IS NULL OR (analyzer_version IS NOT NULL AND btrim(analyzer_version, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF') <> '' AND scoring_version IS NOT NULL AND btrim(scoring_version, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF') <> '')` |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `aeo_analyses_page_id_tenant_id_fkey` | `page_id, tenant_id` | `pages` | `id, organization_id` | cascade |
| `aeo_analyses_tenant_id_organizations_id_fk` | `tenant_id` | `organizations` | `id` | cascade |

---

## Table: `ai_engines`

- **Ownership Scope:** GLOBAL_SHARED
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (GLOBAL_SHARED)
- **Migration Coverage:** Not applicable (GLOBAL_SHARED)
- **Runtime Enforcement Verification:** Not applicable (GLOBAL_SHARED)
- **Status:** `ORPHAN-TABLE` (LEGACY-CANDIDATE)
- **Consumers:** -

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `capabilities` | `text[]` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `is_active` | `boolean` | ✅ | ❌ | `true` |
| `name` | `text` | ✅ | ❌ | NULL |
| `provider` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `version` | `text` | ✅ | ❌ | NULL |
| `version_num` | `integer` | ✅ | ❌ | `1` |

---

## Table: `ai_observations`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `ORPHAN-TABLE` (LEGACY-CANDIDATE)
- **Consumers:** -

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `engine_id` | `uuid` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `observed_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `parsed_sentiment` | `text` | ✅ | ❌ | NULL |
| `position_rank` | `integer` | ❌ | ❌ | NULL |
| `prompt_id` | `uuid` | ✅ | ❌ | NULL |
| `raw_response_text` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `version` | `integer` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_ai_observations_engine` | `engine_id` | `btree` | ❌ | — |
| `idx_ai_observations_organization` | `organization_id` | `btree` | ❌ | — |
| `idx_ai_observations_prompt` | `prompt_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `ai_observations_engine_id_ai_engines_id_fk` | `engine_id` | `ai_engines` | `id` | cascade |
| `ai_observations_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `ai_observations_prompt_id_prompts_id_fk` | `prompt_id` | `prompts` | `id` | cascade |

---

## Table: `ai_provider_configs`

- **Ownership Scope:** PLATFORM_OWNED
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (PLATFORM_OWNED)
- **Migration Coverage:** Not applicable (PLATFORM_OWNED)
- **Runtime Enforcement Verification:** Not applicable (PLATFORM_OWNED)
- **Status:** `WIRED`
- **Consumers:** `src/features/admin/infrastructure/persistence/postgres/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `api_key_masked` | `text` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `endpoint_url` | `text` | ✅ | ❌ | NULL |
| `failover_provider_id` | `uuid` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `is_active` | `boolean` | ✅ | ❌ | `true` |
| `provider_name` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_ai_provider_configs_active` | `is_active` | `btree` | ❌ | — |

---

## Table: `ai_visibility_audits`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `ai_search_share_score` | `integer` | ✅ | ❌ | NULL |
| `audited_engine_ids` | `text[]` | ✅ | ❌ | NULL |
| `audited_prompts_count` | `integer` | ✅ | ❌ | NULL |
| `brand_authority_score` | `integer` | ✅ | ❌ | NULL |
| `citation_reliability_score` | `integer` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `dimensions_json` | `jsonb` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `overall_score` | `integer` | ✅ | ❌ | NULL |
| `raw_observations_count` | `integer` | ✅ | ❌ | NULL |
| `recommendation_share_score` | `integer` | ✅ | ❌ | NULL |
| `sentiment_score` | `integer` | ✅ | ❌ | NULL |
| `status` | `text` | ✅ | ❌ | `'completed'` |
| `target_brand_name` | `text` | ✅ | ❌ | NULL |
| `target_domain` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_ai_vis_audits_brand` | `target_brand_name` | `btree` | ❌ | — |
| `idx_ai_vis_audits_org` | `organization_id` | `btree` | ❌ | — |
| `idx_ai_vis_audits_status` | `status` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `ai_visibility_audits_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `api_keys`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `scripts/api/issue-key.ts`, `scripts/api/revoke-key.ts`, `src/features/public-api/repositories/api-key-repository.ts`, `tests/features/public-api/public-api.test.ts`, `tests/unit/core/tenant-context/system-mode-bypass.test.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `expires_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `hash` | `text` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `is_active` | `boolean` | ✅ | ❌ | `true` |
| `last_used_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `name` | `text` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `prefix` | `text` | ✅ | ❌ | NULL |
| `revoked_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_api_keys_organization` | `organization_id` | `btree` | ❌ | — |

### Unique Constraints

| Name | Columns | Nulls Not Distinct |
|---|---|---|
| `api_keys_prefix_unique` | `prefix` | ❌ |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `api_keys_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `audit_prompts`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `audit_id` | `uuid` | ✅ | ❌ | NULL |
| `category` | `text` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `prompt_text` | `text` | ✅ | ❌ | NULL |
| `weight` | `double precision` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_audit_prompts_audit` | `audit_id` | `btree` | ❌ | — |
| `idx_audit_prompts_org` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `audit_prompts_audit_id_ai_visibility_audits_id_fk` | `audit_id` | `ai_visibility_audits` | `id` | cascade |
| `audit_prompts_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `audit_records`

- **Ownership Scope:** WORKSPACE_GLOBAL
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (WORKSPACE_GLOBAL)
- **Migration Coverage:** Not applicable (WORKSPACE_GLOBAL)
- **Runtime Enforcement Verification:** Not applicable (WORKSPACE_GLOBAL)
- **Status:** `WIRED`
- **Consumers:** `scripts/auth/grant-super-admin.ts`, `src/app/actions/account.ts`, `src/core/database/tenant-context/index.ts`, `src/features/admin/infrastructure/persistence/postgres/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `action` | `text` | ✅ | ❌ | NULL |
| `actor_email` | `text` | ✅ | ❌ | NULL |
| `actor_id` | `text` | ✅ | ❌ | NULL |
| `actor_role` | `text` | ✅ | ❌ | NULL |
| `error_details` | `text` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `ip_address` | `text` | ✅ | ❌ | NULL |
| `payload_after` | `text` | ❌ | ❌ | NULL |
| `payload_before` | `text` | ❌ | ❌ | NULL |
| `resource_id` | `text` | ✅ | ❌ | NULL |
| `resource_type` | `text` | ✅ | ❌ | NULL |
| `status` | `text` | ✅ | ❌ | NULL |
| `timestamp` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `user_agent` | `text` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_audit_records_actor` | `actor_id` | `btree` | ❌ | — |
| `idx_audit_records_resource` | `resource_type, resource_id` | `btree` | ❌ | — |
| `idx_audit_records_timestamp` | `timestamp` | `btree` | ❌ | — |

---

## Table: `auth_rate_limits`

- **Ownership Scope:** PLATFORM_OWNED
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (PLATFORM_OWNED)
- **Migration Coverage:** Not applicable (PLATFORM_OWNED)
- **Runtime Enforcement Verification:** Not applicable (PLATFORM_OWNED)
- **Status:** `WIRED`
- **Consumers:** `src/app/actions/auth.ts`, `src/app/api/v1/audit/free/route.ts`, `src/services/audit/free-audit-rate-limit-cleanup.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `attempts` | `integer` | ✅ | ❌ | `1` |
| `bucket_key` | `text` | ✅ | ❌ | NULL |
| `endpoint` | `text` | ✅ | ❌ | NULL |
| `expires_at` | `timestamp with time zone` | ✅ | ❌ | NULL |

### Composite Primary Keys

| Name | Columns |
|---|---|
| `auth_rate_limits_endpoint_bucket_key_pk` | `endpoint, bucket_key` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_auth_rate_limits_expires` | `expires_at` | `btree` | ❌ | — |

---

## Table: `brand_associations`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `association_score` | `double precision` | ✅ | ❌ | `0` |
| `attribute_name` | `text` | ✅ | ❌ | NULL |
| `brand_id` | `uuid` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `mention_count` | `integer` | ✅ | ❌ | `0` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `sample_excerpts` | `text[]` | ✅ | ❌ | `'{}'::text[]` |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_brand_associations_brand` | `brand_id` | `btree` | ❌ | — |
| `idx_brand_associations_tenant` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `brand_associations_brand_id_brands_id_fk` | `brand_id` | `brands` | `id` | cascade |
| `brand_associations_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `brand_entity_associations`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `brand_id` | `uuid` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `entity_id` | `uuid` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `properties` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `relationship_type` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `version` | `integer` | ✅ | ❌ | `1` |
| `weight` | `double precision` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_brand_entity_associations_active_unique` | `organization_id, brand_id, entity_id, relationship_type` | `btree` | ✅ | `deleted_at IS NULL` |
| `idx_brand_entity_associations_brand_org` | `brand_id, organization_id` | `btree` | ❌ | — |
| `idx_brand_entity_associations_entity_org` | `entity_id, organization_id` | `btree` | ❌ | — |
| `idx_brand_entity_associations_org` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `brand_entity_associations_brand_id_org_id_fkey` | `brand_id, organization_id` | `brands` | `id, organization_id` | cascade |
| `brand_entity_associations_entity_id_org_id_fkey` | `entity_id, organization_id` | `entities` | `id, organization_id` | cascade |
| `brand_entity_associations_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `brand_mentions`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `ORPHAN-TABLE` (LEGACY-CANDIDATE)
- **Consumers:** -

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `brand_id` | `uuid` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `is_recommended` | `boolean` | ✅ | ❌ | `false` |
| `mention_context` | `text` | ✅ | ❌ | NULL |
| `observation_id` | `uuid` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `sentiment_score` | `double precision` | ✅ | ❌ | `0` |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `version` | `integer` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_brand_mentions_brand` | `brand_id` | `btree` | ❌ | — |
| `idx_brand_mentions_organization` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `brand_mentions_brand_id_brands_id_fk` | `brand_id` | `brands` | `id` | cascade |
| `brand_mentions_observation_id_ai_observations_id_fk` | `observation_id` | `ai_observations` | `id` | cascade |
| `brand_mentions_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `brands`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/app/actions/brand-onboarding.ts`, `src/app/actions/brand-profile.ts`, `src/features/ai-intelligence/repositories/index.ts`, `tests/isolation/prompt-execution-savepoint-integrity.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `aliases` | `text[]` | ✅ | ❌ | `'{}'::text[]` |
| `canonical_domain` | `text` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `industry` | `text` | ❌ | ❌ | NULL |
| `name` | `text` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `properties` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `target_markets` | `text[]` | ✅ | ❌ | `'{}'::text[]` |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `version` | `integer` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_brands_domain` | `canonical_domain` | `btree` | ❌ | — |
| `idx_brands_id_organization_id_fk` | `id, organization_id` | `btree` | ✅ | — |
| `idx_brands_organization` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `brands_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `citation_occurrences`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`, `tests/isolation/citation-occurrence-integrity.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `citation_position` | `integer` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `engine_id` | `text` | ✅ | ❌ | NULL |
| `excerpt_text` | `text` | ❌ | ❌ | NULL |
| `execution_id` | `uuid` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `is_brand_mentioned` | `boolean` | ✅ | ❌ | `false` |
| `occurred_at` | `timestamp with time zone` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `prompt_text` | `text` | ✅ | ❌ | NULL |
| `sentiment_score` | `double precision` | ✅ | ❌ | `0` |
| `source_id` | `uuid` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_citation_occurrences_execution` | `organization_id, execution_id` | `btree` | ❌ | — |
| `idx_citation_occurrences_source` | `organization_id, source_id` | `btree` | ❌ | — |
| `idx_citation_occurrences_tenant` | `organization_id` | `btree` | ❌ | — |
| `uq_citation_occurrences_execution_position` | `organization_id, execution_id, citation_position` | `btree` | ✅ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `citation_occurrences_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `fk_citation_occurrences_execution_tenant` | `organization_id, execution_id` | `prompt_executions` | `organization_id, id` | cascade |
| `fk_citation_occurrences_source_tenant` | `organization_id, source_id` | `citation_sources` | `organization_id, id` | cascade |

---

## Table: `citation_sources`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`, `tests/isolation/citation-occurrence-integrity.ts`, `tests/isolation/prompt-execution-savepoint-integrity.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `authority_score` | `integer` | ✅ | ❌ | `50` |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `domain` | `text` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `is_verified_domain` | `boolean` | ✅ | ❌ | `false` |
| `metadata` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `publisher_category` | `text` | ✅ | ❌ | `'General'` |
| `publisher_name` | `text` | ❌ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `url` | `text` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_citation_sources_tenant` | `organization_id` | `btree` | ❌ | — |
| `idx_citation_sources_url_org` | `organization_id, url` | `btree` | ✅ | — |
| `uq_citation_sources_organization_id_id` | `organization_id, id` | `btree` | ✅ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `citation_sources_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `citations`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `ORPHAN-TABLE` (LEGACY-CANDIDATE)
- **Consumers:** -

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `anchor_text` | `text` | ❌ | ❌ | NULL |
| `citation_order` | `integer` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `domain` | `text` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `observation_id` | `uuid` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `url` | `text` | ✅ | ❌ | NULL |
| `version` | `integer` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_citations_domain` | `domain` | `btree` | ❌ | — |
| `idx_citations_observation` | `observation_id` | `btree` | ❌ | — |
| `idx_citations_organization` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `citations_observation_id_ai_observations_id_fk` | `observation_id` | `ai_observations` | `id` | cascade |
| `citations_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `competitive_analyses`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `ORPHAN-TABLE` (LEGACY-CANDIDATE)
- **Consumers:** -

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `advantages` | `jsonb` | ✅ | ❌ | NULL |
| `comparison_data` | `jsonb` | ✅ | ❌ | NULL |
| `competitor_urls` | `text[]` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ❌ | ❌ | `NOW()` |
| `gaps` | `jsonb` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `market_position` | `text` | ✅ | ❌ | NULL |
| `opportunities` | `jsonb` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `overall_score` | `integer` | ✅ | ❌ | NULL |
| `user_url` | `text` | ✅ | ❌ | NULL |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `competitive_analyses_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `competitive_seo_findings`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `competitor_id` | `uuid` | ❌ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `description` | `text` | ✅ | ❌ | NULL |
| `evidence` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `finding_type` | `text` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `impact_score` | `integer` | ✅ | ❌ | `0` |
| `recommendation` | `text` | ✅ | ❌ | NULL |
| `severity` | `text` | ✅ | ❌ | NULL |
| `tenant_id` | `uuid` | ✅ | ❌ | NULL |
| `title` | `text` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_comp_seo_findings_comp` | `competitor_id` | `btree` | ❌ | — |
| `idx_comp_seo_findings_tenant` | `tenant_id` | `btree` | ❌ | — |
| `idx_comp_seo_findings_type` | `finding_type` | `btree` | ❌ | — |

### Check Constraints

| Name | Expression |
|---|---|
| `competitive_seo_findings_finding_type_check` | `finding_type IN (     'technical_gap', 'content_gap', 'keyword_gap', 'topic_gap', 'structural_difference',     'ai_visibility_gap', 'citation_gap', 'prompt_gap', 'brand_mention_gap', 'ai_recommendation_gap', 'citation_overlap'   )` |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `competitive_seo_findings_competitor_id_competitors_id_fk` | `competitor_id` | `competitors` | `id` | set null |
| `competitive_seo_findings_tenant_id_organizations_id_fk` | `tenant_id` | `organizations` | `id` | cascade |

---

## Table: `competitor_changes`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `change_type` | `text` | ✅ | ❌ | NULL |
| `competitor_id` | `uuid` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `details` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `detected_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `severity` | `text` | ✅ | ❌ | NULL |
| `summary` | `text` | ✅ | ❌ | NULL |
| `tenant_id` | `uuid` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_competitor_changes_comp` | `competitor_id` | `btree` | ❌ | — |
| `idx_competitor_changes_tenant` | `tenant_id` | `btree` | ❌ | — |
| `idx_competitor_changes_type` | `change_type` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `competitor_changes_competitor_id_competitors_id_fk` | `competitor_id` | `competitors` | `id` | cascade |
| `competitor_changes_tenant_id_organizations_id_fk` | `tenant_id` | `organizations` | `id` | cascade |

---

## Table: `competitors`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `domain` | `text` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `is_direct` | `boolean` | ✅ | ❌ | `true` |
| `metadata` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `name` | `text` | ✅ | ❌ | NULL |
| `normalized_url` | `text` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `version` | `integer` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_competitors_domain_org` | `organization_id, domain` | `btree` | ✅ | `deleted_at IS NULL` |
| `idx_competitors_organization` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `competitors_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `crawl_cache`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/acquisition/infrastructure/persistence/postgres/crawl-cache-repository.ts`, `tests/features/acquisition/integration/run-all.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `cache_key` | `text` | ✅ | ❌ | NULL |
| `cache_scope` | `text` | ✅ | ❌ | `'tenant'` |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `expires_at` | `timestamp with time zone` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `normalized_result` | `jsonb` | ✅ | ❌ | NULL |
| `tenant_id` | `uuid` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_crawl_cache_key` | `tenant_id, cache_scope, cache_key` | `btree` | ✅ | — |

### Check Constraints

| Name | Expression |
|---|---|
| `crawl_cache_scope_check` | `cache_scope = 'tenant'` |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `crawl_cache_tenant_id_organizations_id_fk` | `tenant_id` | `organizations` | `id` | cascade |

---

## Table: `crawl_jobs`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/acquisition/infrastructure/persistence/postgres/crawl-job-repository.ts`, `tests/features/acquisition/integration/run-all.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `attempts` | `integer` | ✅ | ❌ | `0` |
| `bytes_processed` | `bigint` | ❌ | ❌ | NULL |
| `cache_key` | `text` | ✅ | ❌ | NULL |
| `cache_outcome` | `text` | ❌ | ❌ | NULL |
| `cancellation_reason` | `text` | ❌ | ❌ | NULL |
| `cancellation_requested_by` | `text` | ❌ | ❌ | NULL |
| `cancelled_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `claimed_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `completed_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `correlation_id` | `text` | ❌ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `dedup_key` | `text` | ✅ | ❌ | NULL |
| `duration_ms` | `integer` | ❌ | ❌ | NULL |
| `error` | `jsonb` | ❌ | ❌ | NULL |
| `heartbeat_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `lease_expires_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `max_attempts` | `integer` | ✅ | ❌ | NULL |
| `normalized_url` | `text` | ✅ | ❌ | NULL |
| `page_count` | `integer` | ❌ | ❌ | NULL |
| `policy` | `jsonb` | ✅ | ❌ | NULL |
| `priority` | `integer` | ✅ | ❌ | `0` |
| `provider_id` | `text` | ❌ | ❌ | NULL |
| `provider_job_id` | `text` | ❌ | ❌ | NULL |
| `request_id` | `text` | ❌ | ❌ | NULL |
| `requested_url` | `text` | ✅ | ❌ | NULL |
| `result_ref` | `uuid` | ❌ | ❌ | NULL |
| `scheduled_for` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `started_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `status` | `text` | ✅ | ❌ | `'PENDING'` |
| `tenant_id` | `uuid` | ✅ | ❌ | NULL |
| `trace_id` | `text` | ❌ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `version` | `integer` | ✅ | ❌ | `1` |
| `worker_id` | `text` | ❌ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_crawl_jobs_active_dedup` | `tenant_id, dedup_key` | `btree` | ✅ | `status IN ('PENDING', 'QUEUED', 'RUNNING')` |
| `idx_crawl_jobs_provider_job_id` | `provider_job_id` | `btree` | ❌ | — |
| `idx_crawl_jobs_status_scheduled` | `status, scheduled_for` | `btree` | ❌ | `status = 'QUEUED'` |
| `idx_crawl_jobs_tenant_created` | `tenant_id, created_at` | `btree` | ❌ | — |
| `idx_crawl_jobs_tenant_status` | `tenant_id, status` | `btree` | ❌ | — |

### Check Constraints

| Name | Expression |
|---|---|
| `crawl_jobs_attempts_check` | `attempts >= 0` |
| `crawl_jobs_cache_outcome_check` | `cache_outcome IS NULL OR cache_outcome IN ('HIT', 'MISS', 'STALE', 'BYPASS')` |
| `crawl_jobs_max_attempts_check` | `max_attempts > 0` |
| `crawl_jobs_status_check` | `status IN ('PENDING', 'QUEUED', 'RUNNING', 'SUCCEEDED', 'PARTIAL', 'FAILED', 'CANCELLED')` |
| `crawl_jobs_version_check` | `version > 0` |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `crawl_jobs_tenant_id_organizations_id_fk` | `tenant_id` | `organizations` | `id` | cascade |

---

## Table: `crawl_results`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/acquisition/infrastructure/persistence/postgres/crawl-result-repository.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `job_id` | `uuid` | ✅ | ❌ | NULL |
| `result` | `jsonb` | ✅ | ❌ | NULL |
| `tenant_id` | `uuid` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `crawl_results_job_unique` | `job_id` | `btree` | ✅ | — |
| `crawl_results_tenant_job_unique` | `tenant_id, job_id` | `btree` | ✅ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `crawl_results_job_id_crawl_jobs_id_fk` | `job_id` | `crawl_jobs` | `id` | cascade |
| `crawl_results_tenant_id_organizations_id_fk` | `tenant_id` | `organizations` | `id` | cascade |

---

## Table: `crawl_snapshots`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/monitoring/repositories/crawl-snapshot-repository.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `captured_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `content_hash` | `text` | ❌ | ❌ | NULL |
| `crawl_job_id` | `uuid` | ✅ | ❌ | NULL |
| `extracted_content` | `text` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `monitoring_config_id` | `uuid` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `snapshot_metadata` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_crawl_snapshots_captured` | `captured_at` | `btree` | ❌ | — |
| `idx_crawl_snapshots_config` | `monitoring_config_id` | `btree` | ❌ | — |
| `idx_crawl_snapshots_org` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `crawl_snapshots_crawl_job_id_crawl_jobs_id_fk` | `crawl_job_id` | `crawl_jobs` | `id` | cascade |
| `crawl_snapshots_monitoring_config_id_monitoring_configs_id_fk` | `monitoring_config_id` | `monitoring_configs` | `id` | cascade |
| `crawl_snapshots_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `credit_transactions`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/billing/services/subscription-service.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `amount` | `integer` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `description` | `text` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `reference_id` | `text` | ❌ | ❌ | NULL |
| `tenant_id` | `uuid` | ✅ | ❌ | NULL |
| `transaction_type` | `text` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_credit_transactions_tenant` | `tenant_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `credit_transactions_tenant_id_organizations_id_fk` | `tenant_id` | `organizations` | `id` | cascade |

---

## Table: `diagnostic_finding_relationships`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `child_finding_id` | `uuid` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `parent_finding_id` | `uuid` | ✅ | ❌ | NULL |
| `relationship_type` | `text` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_diagnostic_rel_child` | `child_finding_id` | `btree` | ❌ | — |
| `idx_diagnostic_rel_org` | `organization_id` | `btree` | ❌ | — |
| `idx_diagnostic_rel_parent` | `parent_finding_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `diagnostic_finding_relationships_child_finding_id_diagnostic_findings_id_fk` | `child_finding_id` | `diagnostic_findings` | `id` | cascade |
| `diagnostic_finding_relationships_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `diagnostic_finding_relationships_parent_finding_id_diagnostic_findings_id_fk` | `parent_finding_id` | `diagnostic_findings` | `id` | cascade |

---

## Table: `diagnostic_findings`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `confidence` | `double precision` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `description` | `text` | ✅ | ❌ | NULL |
| `domain` | `text` | ✅ | ❌ | NULL |
| `evidence` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `finding_type` | `text` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `impact_score` | `integer` | ✅ | ❌ | `0` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `recommendation` | `text` | ✅ | ❌ | NULL |
| `severity` | `text` | ✅ | ❌ | NULL |
| `status` | `text` | ✅ | ❌ | `'open'` |
| `title` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_diagnostic_findings_domain` | `domain` | `btree` | ❌ | — |
| `idx_diagnostic_findings_org` | `organization_id` | `btree` | ❌ | — |
| `idx_diagnostic_findings_status` | `status` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `diagnostic_findings_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `document_embeddings`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/app/api/v1/audit/aeo-insight/route.ts`, `src/services/knowledge-graph/vector-store.ts`, `tests/features/audit/aeo-insight.test.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `content_chunk` | `text` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `embedding` | `vector(768)` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `metadata` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `tenant_id` | `uuid` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_document_embeddings_embedding` | `embedding` | `hnsw` | ❌ | — |
| `idx_document_embeddings_tenant` | `tenant_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `document_embeddings_tenant_id_organizations_id_fk` | `tenant_id` | `organizations` | `id` | cascade |

---

## Table: `domain_verification_challenges`

- **Ownership Scope:** USER_OWNED
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (USER_OWNED)
- **Migration Coverage:** Not applicable (USER_OWNED)
- **Runtime Enforcement Verification:** Not applicable (USER_OWNED)
- **Status:** `WIRED`
- **Consumers:** `src/app/actions/seo-domain-verification.ts`, `src/features/seo/domain/consume-domain-verification-challenge.ts`, `tests/isolation/suite.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `consumed_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `domain` | `text` | ✅ | ❌ | NULL |
| `expires_at` | `timestamp with time zone` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `nonce_hash` | `text` | ✅ | ❌ | NULL |
| `session_token_hash` | `text` | ✅ | ❌ | NULL |
| `user_id` | `text` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_domain_verification_challenges_expiry` | `expires_at` | `btree` | ❌ | — |
| `idx_domain_verification_challenges_session_state` | `user_id, session_token_hash, domain, consumed_at, expires_at` | `btree` | ❌ | — |

### Unique Constraints

| Name | Columns | Nulls Not Distinct |
|---|---|---|
| `domain_verification_challenges_nonce_hash_unique` | `nonce_hash` | ❌ |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `domain_verification_challenges_user_id_users_id_fk` | `user_id` | `users` | `id` | cascade |

---

## Table: `email_verification_tokens`

- **Ownership Scope:** USER_OWNED
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (USER_OWNED)
- **Migration Coverage:** Not applicable (USER_OWNED)
- **Runtime Enforcement Verification:** Not applicable (USER_OWNED)
- **Status:** `WIRED`
- **Consumers:** `src/app/actions/auth.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `consumed_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `expires_at` | `timestamp with time zone` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `token_hash` | `text` | ✅ | ❌ | NULL |
| `user_id` | `text` | ✅ | ❌ | NULL |

### Unique Constraints

| Name | Columns | Nulls Not Distinct |
|---|---|---|
| `email_verification_tokens_token_hash_unique` | `token_hash` | ❌ |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `email_verification_tokens_user_id_users_id_fk` | `user_id` | `users` | `id` | cascade |

---

## Table: `entities`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`, `src/services/knowledge-graph/graph-store.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `description` | `text` | ❌ | ❌ | NULL |
| `entity_type` | `text` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `name` | `text` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `properties` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `version` | `integer` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_entities_id_organization_id_fk` | `id, organization_id` | `btree` | ✅ | — |
| `idx_entities_organization` | `organization_id` | `btree` | ❌ | — |
| `idx_entities_type` | `entity_type` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `entities_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `entity_relationships`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `properties` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `relationship_type` | `text` | ✅ | ❌ | NULL |
| `source_entity_id` | `uuid` | ✅ | ❌ | NULL |
| `target_entity_id` | `uuid` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `version` | `integer` | ✅ | ❌ | `1` |
| `weight` | `double precision` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_entity_relationships_active_unique` | `organization_id, source_entity_id, target_entity_id, relationship_type` | `btree` | ✅ | `deleted_at IS NULL` |
| `idx_entity_relationships_org` | `organization_id` | `btree` | ❌ | — |
| `idx_entity_relationships_source` | `source_entity_id` | `btree` | ❌ | — |
| `idx_entity_relationships_source_org` | `source_entity_id, organization_id` | `btree` | ❌ | — |
| `idx_entity_relationships_target` | `target_entity_id` | `btree` | ❌ | — |
| `idx_entity_relationships_target_org` | `target_entity_id, organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `entity_relationships_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `entity_relationships_source_entity_id_org_id_fkey` | `source_entity_id, organization_id` | `entities` | `id, organization_id` | cascade |
| `entity_relationships_target_entity_id_org_id_fkey` | `target_entity_id, organization_id` | `entities` | `id, organization_id` | cascade |

---

## Table: `faq_opportunities`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`, `tests/isolation/aeo-persistence-integrity.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `aeo_analysis_id` | `uuid` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `evidence_source_id` | `uuid` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `opportunity_score` | `integer` | ✅ | ❌ | `50` |
| `priority` | `text` | ❌ | ❌ | NULL |
| `question_text` | `text` | ✅ | ❌ | NULL |
| `source_type` | `text` | ❌ | ❌ | NULL |
| `status` | `text` | ❌ | ❌ | NULL |
| `suggested_answer` | `text` | ❌ | ❌ | NULL |
| `tenant_id` | `uuid` | ✅ | ❌ | NULL |
| `user_intent` | `text` | ✅ | ❌ | `'Informational'` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_faq_opps_analysis` | `aeo_analysis_id, tenant_id` | `btree` | ❌ | — |
| `idx_faq_opps_analysis_question` | `tenant_id, aeo_analysis_id, question_text` | `btree` | ✅ | — |
| `idx_faq_opps_tenant` | `tenant_id` | `btree` | ❌ | — |

### Check Constraints

| Name | Expression |
|---|---|
| `faq_opportunities_priority_check` | `priority IS NULL OR priority IN ('low', 'medium', 'high')` |
| `faq_opportunities_status_check` | `status IS NULL OR status IN ('active', 'implemented', 'ignored')` |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `faq_opportunities_aeo_analysis_id_tenant_id_fkey` | `aeo_analysis_id, tenant_id` | `aeo_analyses` | `id, tenant_id` | cascade |
| `faq_opportunities_tenant_id_organizations_id_fk` | `tenant_id` | `organizations` | `id` | cascade |

---

## Table: `feature_flags`

- **Ownership Scope:** PLATFORM_OWNED
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (PLATFORM_OWNED)
- **Migration Coverage:** Not applicable (PLATFORM_OWNED)
- **Runtime Enforcement Verification:** Not applicable (PLATFORM_OWNED)
- **Status:** `WIRED`
- **Consumers:** `src/features/admin/infrastructure/persistence/postgres/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `description` | `text` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `is_enabled_globally` | `boolean` | ✅ | ❌ | `false` |
| `key` | `text` | ✅ | ❌ | NULL |
| `name` | `text` | ✅ | ❌ | NULL |
| `tenant_overrides` | `text` | ✅ | ❌ | `'{}'` |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_feature_flags_key` | `key` | `btree` | ❌ | — |

### Unique Constraints

| Name | Columns | Nulls Not Distinct |
|---|---|---|
| `feature_flags_key_unique` | `key` | ❌ |

---

## Table: `historical_metrics`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `dimensions` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `entity_id` | `uuid` | ✅ | ❌ | NULL |
| `entity_type` | `text` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `metric_name` | `text` | ✅ | ❌ | NULL |
| `metric_value` | `double precision` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `recorded_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_historical_metrics_lookup` | `organization_id, entity_type, entity_id, metric_name` | `btree` | ❌ | — |
| `idx_historical_metrics_time` | `recorded_at` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `historical_metrics_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `keywords`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `cpc` | `double precision` | ❌ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `intent` | `text` | ❌ | ❌ | NULL |
| `language` | `text` | ✅ | ❌ | `'en'` |
| `normalized_term` | `text` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `search_volume` | `integer` | ❌ | ❌ | NULL |
| `term` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `version` | `integer` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_keywords_id_organization_id_fk` | `id, organization_id` | `btree` | ✅ | — |
| `idx_keywords_organization` | `organization_id` | `btree` | ❌ | — |
| `idx_keywords_term_org` | `organization_id, normalized_term` | `btree` | ✅ | `deleted_at IS NULL` |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `keywords_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `keywords_topics`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `keyword_id` | `uuid` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `topic_id` | `uuid` | ✅ | ❌ | NULL |

### Composite Primary Keys

| Name | Columns |
|---|---|
| `keywords_topics_keyword_id_topic_id_pk` | `keyword_id, topic_id` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_keywords_topics_keyword_id_org_id_fk` | `keyword_id, organization_id` | `btree` | ❌ | — |
| `idx_keywords_topics_org` | `organization_id` | `btree` | ❌ | — |
| `idx_keywords_topics_topic_id_org_id_fk` | `topic_id, organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `keywords_topics_keyword_id_org_id_fkey` | `keyword_id, organization_id` | `keywords` | `id, organization_id` | cascade |
| `keywords_topics_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `keywords_topics_topic_id_org_id_fkey` | `topic_id, organization_id` | `topics` | `id, organization_id` | cascade |

---

## Table: `kg_alignments`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`, `tests/isolation/aeo-persistence-integrity.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `actual_value` | `text` | ❌ | ❌ | NULL |
| `aeo_analysis_id` | `uuid` | ✅ | ❌ | NULL |
| `alignment_status` | `text` | ✅ | ❌ | `'unmapped'` |
| `alignment_type` | `text` | ❌ | ❌ | NULL |
| `confidence` | `double precision` | ❌ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `entity_name` | `text` | ✅ | ❌ | NULL |
| `entity_type` | `text` | ✅ | ❌ | NULL |
| `expected_value` | `text` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `property_name` | `text` | ❌ | ❌ | NULL |
| `tenant_id` | `uuid` | ✅ | ❌ | NULL |
| `wikidata_id` | `text` | ❌ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_kg_alignments_analysis` | `aeo_analysis_id, tenant_id` | `btree` | ❌ | — |
| `idx_kg_alignments_analysis_entity_property` | `tenant_id, aeo_analysis_id, alignment_type, entity_name, COALESCE("property_name", '')` | `btree` | ✅ | `alignment_type IS NOT NULL` |
| `idx_kg_alignments_tenant` | `tenant_id` | `btree` | ❌ | — |

### Check Constraints

| Name | Expression |
|---|---|
| `kg_alignments_alignment_type_check` | `alignment_type IS NULL OR alignment_type IN ('kg_to_content', 'content_to_kg')` |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `kg_alignments_aeo_analysis_id_tenant_id_fkey` | `aeo_analysis_id, tenant_id` | `aeo_analyses` | `id, tenant_id` | cascade |
| `kg_alignments_tenant_id_organizations_id_fk` | `tenant_id` | `organizations` | `id` | cascade |

---

## Table: `kg_entities`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `scripts/database/kg-migration-integrity.ts`, `src/app/api/v1/audit/aeo-insight/route.ts`, `src/services/knowledge-graph/graph-store.ts`, `tests/features/audit/aeo-insight.test.ts`, `tests/services/ingestion/document-ingestion.test.ts`, `tests/services/knowledge-graph/graph-store.test.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `canonical_entity_id` | `uuid` | ❌ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `name` | `text` | ✅ | ❌ | NULL |
| `properties` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `resolution_method` | `text` | ❌ | ❌ | NULL |
| `resolution_status` | `text` | ✅ | ❌ | `'unresolved'` |
| `resolved_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `source_chunk_ids` | `jsonb` | ✅ | ❌ | `'[]'::jsonb` |
| `tenant_id` | `uuid` | ✅ | ❌ | NULL |
| `type` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_kg_entities_canonical_entity` | `tenant_id, canonical_entity_id` | `btree` | ❌ | — |
| `idx_kg_entities_id_tenant_id_fk` | `id, tenant_id` | `btree` | ✅ | — |
| `idx_kg_entities_name` | `name` | `btree` | ❌ | — |
| `idx_kg_entities_tenant` | `tenant_id` | `btree` | ❌ | — |

### Check Constraints

| Name | Expression |
|---|---|
| `kg_entities_matched_method_check` | `resolution_status <> 'matched' OR resolution_method IS NOT NULL` |
| `kg_entities_resolution_consistency_check` | `(resolution_status = 'matched') = (canonical_entity_id IS NOT NULL)` |
| `kg_entities_resolution_status_check` | `resolution_status IN ('matched', 'unresolved', 'ambiguous')` |
| `kg_entities_source_chunk_ids_array_check` | `jsonb_typeof(source_chunk_ids) = 'array'` |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `kg_entities_canonical_entity_id_tenant_id_fkey` | `canonical_entity_id, tenant_id` | `entities` | `id, organization_id` | no action |
| `kg_entities_tenant_id_organizations_id_fk` | `tenant_id` | `organizations` | `id` | cascade |

---

## Table: `kg_relationships`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/app/api/v1/audit/aeo-insight/route.ts`, `src/services/knowledge-graph/graph-store.ts`, `src/services/knowledge-graph/vector-store.ts`, `tests/features/audit/aeo-insight.test.ts`, `tests/services/ingestion/document-ingestion.test.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `properties` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `relationship_type` | `text` | ✅ | ❌ | NULL |
| `source_entity_id` | `uuid` | ✅ | ❌ | NULL |
| `target_entity_id` | `uuid` | ✅ | ❌ | NULL |
| `tenant_id` | `uuid` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_kg_relationships_source` | `source_entity_id` | `btree` | ❌ | — |
| `idx_kg_relationships_source_tenant` | `source_entity_id, tenant_id` | `btree` | ❌ | — |
| `idx_kg_relationships_target` | `target_entity_id` | `btree` | ❌ | — |
| `idx_kg_relationships_target_tenant` | `target_entity_id, tenant_id` | `btree` | ❌ | — |
| `idx_kg_relationships_tenant` | `tenant_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `kg_relationships_source_entity_id_tenant_id_fkey` | `source_entity_id, tenant_id` | `kg_entities` | `id, tenant_id` | cascade |
| `kg_relationships_target_entity_id_tenant_id_fkey` | `target_entity_id, tenant_id` | `kg_entities` | `id, tenant_id` | cascade |
| `kg_relationships_tenant_id_organizations_id_fk` | `tenant_id` | `organizations` | `id` | cascade |

---

## Table: `monitoring_alerts`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/monitoring/repositories/monitoring-alert-repository.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `alert_type` | `text` | ✅ | ❌ | NULL |
| `crawl_snapshot_id` | `uuid` | ❌ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `dedup_key` | `text` | ✅ | ❌ | NULL |
| `event_metadata` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `message` | `text` | ✅ | ❌ | NULL |
| `monitoring_config_id` | `uuid` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `severity` | `text` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_monitoring_alerts_config` | `monitoring_config_id` | `btree` | ❌ | — |
| `idx_monitoring_alerts_dedup` | `organization_id, dedup_key` | `btree` | ✅ | — |
| `idx_monitoring_alerts_org` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `monitoring_alerts_crawl_snapshot_id_crawl_snapshots_id_fk` | `crawl_snapshot_id` | `crawl_snapshots` | `id` | cascade |
| `monitoring_alerts_monitoring_config_id_monitoring_configs_id_fk` | `monitoring_config_id` | `monitoring_configs` | `id` | cascade |
| `monitoring_alerts_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `monitoring_configs`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/monitoring/repositories/monitoring-config-repository.ts`, `tests/isolation/workspace-website-integrity.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `crawl_policy` | `jsonb` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `enabled` | `boolean` | ✅ | ❌ | `true` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `target_url` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `website_id` | `uuid` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_monitoring_configs_org` | `organization_id` | `btree` | ❌ | — |
| `idx_monitoring_configs_website` | `website_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `monitoring_configs_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `monitoring_configs_website_id_organization_id_websites_id_organization_id_fk` | `website_id, organization_id` | `websites` | `id, organization_id` | cascade |

---

## Table: `organization_invitations`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/app/actions/workspace.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `email` | `text` | ✅ | ❌ | NULL |
| `expires_at` | `timestamp with time zone` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `role` | `text` | ✅ | ❌ | NULL |
| `status` | `text` | ✅ | ❌ | `'pending'` |
| `token_hash` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_org_invitations_email` | `email` | `btree` | ❌ | — |
| `idx_org_invitations_token` | `token_hash` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `organization_invitations_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `organization_members`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `scripts/auth/grant-super-admin.ts`, `src/app/actions/account.ts`, `src/app/actions/auth.ts`, `src/app/actions/brand-onboarding.ts`, `src/app/actions/workspace.ts`, `src/features/seo/domain/consume-domain-verification-challenge.ts`, `src/services/auth/authorization.ts`, `src/services/auth/session.ts`, `src/services/auth/workspace-admin-invariant.ts`, `tests/isolation/suite.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `role` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `user_id` | `text` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_org_members_user_id` | `user_id` | `btree` | ❌ | — |
| `idx_org_members_user_org` | `organization_id, user_id` | `btree` | ✅ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `organization_members_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `organization_members_user_id_users_id_fk` | `user_id` | `users` | `id` | cascade |

---

## Table: `organizations`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `scripts/auth/grant-super-admin.ts`, `src/app/actions/account.ts`, `src/app/actions/auth.ts`, `src/app/actions/brand-onboarding.ts`, `src/app/actions/workspace.ts`, `src/features/admin/infrastructure/persistence/postgres/index.ts`, `src/features/ai-intelligence/repositories/index.ts`, `src/features/seo/domain/consume-domain-verification-challenge.ts`, `src/services/auth/authorization.ts`, `src/services/auth/session.ts`, `src/services/auth/workspace-locks.ts`, `tests/features/acquisition/integration/run-all.ts`, `tests/features/admin/tenant-isolation-behavior.test.ts`, `tests/features/public-api/public-api.test.ts`, `tests/isolation/aeo-persistence-integrity.ts`, `tests/isolation/citation-occurrence-integrity.ts`, `tests/isolation/prompt-execution-savepoint-integrity.ts`, `tests/isolation/suite.ts`, `tests/isolation/workspace-website-integrity.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `name` | `text` | ✅ | ❌ | NULL |
| `plan` | `text` | ✅ | ❌ | `'free'` |
| `slug` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `version` | `integer` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_organizations_slug` | `slug` | `btree` | ✅ | `deleted_at IS NULL` |

### Unique Constraints

| Name | Columns | Nulls Not Distinct |
|---|---|---|
| `organizations_slug_unique` | `slug` | ❌ |

---

## Table: `pages`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`, `tests/isolation/aeo-persistence-integrity.ts`, `tests/isolation/workspace-website-integrity.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `canonical_url` | `text` | ❌ | ❌ | NULL |
| `content_hash` | `text` | ❌ | ❌ | NULL |
| `content_type` | `text` | ❌ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `http_status` | `integer` | ✅ | ❌ | `200` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `inlink_count` | `integer` | ✅ | ❌ | `0` |
| `last_crawled_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `meta_description` | `text` | ❌ | ❌ | NULL |
| `normalized_url` | `text` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `outlink_count` | `integer` | ✅ | ❌ | `0` |
| `path` | `text` | ✅ | ❌ | NULL |
| `robots_directives` | `text[]` | ✅ | ❌ | `'{}'::text[]` |
| `title` | `text` | ❌ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `url` | `text` | ✅ | ❌ | NULL |
| `version` | `integer` | ✅ | ❌ | `1` |
| `website_id` | `uuid` | ✅ | ❌ | NULL |
| `word_count` | `integer` | ✅ | ❌ | `0` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_pages_id_organization_id_fk` | `id, organization_id` | `btree` | ✅ | — |
| `idx_pages_organization` | `organization_id` | `btree` | ❌ | — |
| `idx_pages_url_org` | `organization_id, normalized_url` | `btree` | ✅ | `deleted_at IS NULL` |
| `idx_pages_website` | `website_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `pages_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `pages_website_id_organization_id_websites_id_organization_id_fk` | `website_id, organization_id` | `websites` | `id, organization_id` | cascade |

---

## Table: `pages_entities`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `entity_id` | `uuid` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `page_id` | `uuid` | ✅ | ❌ | NULL |
| `salience` | `double precision` | ✅ | ❌ | `1` |

### Composite Primary Keys

| Name | Columns |
|---|---|
| `pages_entities_page_id_entity_id_pk` | `page_id, entity_id` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_pages_entities_entity_id_org_id_fk` | `entity_id, organization_id` | `btree` | ❌ | — |
| `idx_pages_entities_org` | `organization_id` | `btree` | ❌ | — |
| `idx_pages_entities_page_id_org_id_fk` | `page_id, organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `pages_entities_entity_id_org_id_fkey` | `entity_id, organization_id` | `entities` | `id, organization_id` | cascade |
| `pages_entities_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `pages_entities_page_id_org_id_fkey` | `page_id, organization_id` | `pages` | `id, organization_id` | cascade |

---

## Table: `pages_keywords`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `is_primary` | `boolean` | ✅ | ❌ | `false` |
| `keyword_id` | `uuid` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `page_id` | `uuid` | ✅ | ❌ | NULL |

### Composite Primary Keys

| Name | Columns |
|---|---|
| `pages_keywords_page_id_keyword_id_pk` | `page_id, keyword_id` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_pages_keywords_keyword_id_org_id_fk` | `keyword_id, organization_id` | `btree` | ❌ | — |
| `idx_pages_keywords_org` | `organization_id` | `btree` | ❌ | — |
| `idx_pages_keywords_page_id_org_id_fk` | `page_id, organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `pages_keywords_keyword_id_org_id_fkey` | `keyword_id, organization_id` | `keywords` | `id, organization_id` | cascade |
| `pages_keywords_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `pages_keywords_page_id_org_id_fkey` | `page_id, organization_id` | `pages` | `id, organization_id` | cascade |

---

## Table: `pages_topics`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `page_id` | `uuid` | ✅ | ❌ | NULL |
| `score` | `double precision` | ✅ | ❌ | `1` |
| `topic_id` | `uuid` | ✅ | ❌ | NULL |

### Composite Primary Keys

| Name | Columns |
|---|---|
| `pages_topics_page_id_topic_id_pk` | `page_id, topic_id` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_pages_topics_org` | `organization_id` | `btree` | ❌ | — |
| `idx_pages_topics_page_id_org_id_fk` | `page_id, organization_id` | `btree` | ❌ | — |
| `idx_pages_topics_topic_id_org_id_fk` | `topic_id, organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `pages_topics_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `pages_topics_page_id_org_id_fkey` | `page_id, organization_id` | `pages` | `id, organization_id` | cascade |
| `pages_topics_topic_id_org_id_fkey` | `topic_id, organization_id` | `topics` | `id, organization_id` | cascade |

---

## Table: `password_reset_tokens`

- **Ownership Scope:** USER_OWNED
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (USER_OWNED)
- **Migration Coverage:** Not applicable (USER_OWNED)
- **Runtime Enforcement Verification:** Not applicable (USER_OWNED)
- **Status:** `WIRED`
- **Consumers:** `src/app/actions/auth.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `consumed_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `expires_at` | `timestamp with time zone` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `token_hash` | `text` | ✅ | ❌ | NULL |
| `user_id` | `text` | ✅ | ❌ | NULL |

### Unique Constraints

| Name | Columns | Nulls Not Distinct |
|---|---|---|
| `password_reset_tokens_token_hash_unique` | `token_hash` | ❌ |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `password_reset_tokens_user_id_users_id_fk` | `user_id` | `users` | `id` | cascade |

---

## Table: `permissions`

- **Ownership Scope:** WORKSPACE_GLOBAL
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (WORKSPACE_GLOBAL)
- **Migration Coverage:** Not applicable (WORKSPACE_GLOBAL)
- **Runtime Enforcement Verification:** Not applicable (WORKSPACE_GLOBAL)
- **Status:** `ORPHAN-TABLE` (LEGACY-CANDIDATE)
- **Consumers:** -

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `permission_key` | `text` | ✅ | ❌ | NULL |
| `role_id` | `uuid` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_permissions_role_id` | `role_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `permissions_role_id_roles_id_fk` | `role_id` | `roles` | `id` | cascade |

---

## Table: `position_observations`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`, `tests/isolation/prompt-execution-savepoint-integrity.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `analyzer_version` | `text` | ✅ | ❌ | `'1.0.0'` |
| `confidence` | `double precision` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `evidence_excerpt` | `text` | ✅ | ❌ | NULL |
| `evidence_structure` | `text` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `numeric_position` | `integer` | ❌ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `presence` | `text` | ✅ | ❌ | NULL |
| `source_execution_id` | `uuid` | ✅ | ❌ | NULL |
| `subject_entity_id` | `text` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_position_obs_tenant` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `position_observations_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `position_observations_source_execution_id_prompt_executions_id_fk` | `source_execution_id` | `prompt_executions` | `id` | cascade |

---

## Table: `premium_audits`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/app/api/v1/audit/engine/route.ts`, `src/app/api/v1/audit/premium/route.ts`, `src/services/audits/dashboard-audits.ts`, `src/services/dashboard-home/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `grade` | `text` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `issues` | `jsonb` | ✅ | ❌ | NULL |
| `metrics` | `jsonb` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `pages_analyzed` | `integer` | ✅ | ❌ | NULL |
| `recommendations` | `jsonb` | ✅ | ❌ | NULL |
| `score` | `integer` | ✅ | ❌ | NULL |
| `url` | `text` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_premium_audits_organization` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `premium_audits_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `prompt_definitions`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`, `tests/isolation/prompt-execution-savepoint-integrity.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `brand_id` | `uuid` | ✅ | ❌ | NULL |
| `category` | `text` | ✅ | ❌ | NULL |
| `competitors` | `text[]` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `intent` | `text` | ✅ | ❌ | NULL |
| `is_active` | `boolean` | ✅ | ❌ | `true` |
| `locale` | `text` | ✅ | ❌ | NULL |
| `name` | `text` | ✅ | ❌ | NULL |
| `notes` | `text` | ❌ | ❌ | NULL |
| `opt_version` | `integer` | ✅ | ❌ | `1` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `prompt_template` | `text` | ✅ | ❌ | NULL |
| `tags` | `text[]` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `variables` | `jsonb` | ✅ | ❌ | NULL |
| `version` | `integer` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_prompt_definitions_tenant` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `prompt_definitions_brand_id_brands_id_fk` | `brand_id` | `brands` | `id` | cascade |
| `prompt_definitions_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `prompt_executions`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`, `tests/isolation/citation-occurrence-integrity.ts`, `tests/isolation/prompt-execution-savepoint-integrity.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `attempts` | `integer` | ✅ | ❌ | `0` |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `error_message` | `text` | ❌ | ❌ | NULL |
| `executed_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `latency_ms` | `integer` | ❌ | ❌ | NULL |
| `max_attempts` | `integer` | ✅ | ❌ | `3` |
| `model` | `text` | ✅ | ❌ | NULL |
| `model_version` | `text` | ❌ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `prompt_id` | `uuid` | ✅ | ❌ | NULL |
| `prompt_version` | `integer` | ✅ | ❌ | NULL |
| `provider` | `text` | ✅ | ❌ | NULL |
| `resolved_prompt_text` | `text` | ✅ | ❌ | NULL |
| `response_origin` | `text` | ✅ | ❌ | `'unknown'` |
| `response_text` | `text` | ❌ | ❌ | NULL |
| `scheduled_for` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `status` | `text` | ✅ | ❌ | `'queued'` |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `variables_values` | `jsonb` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_prompt_executions_status` | `status` | `btree` | ❌ | — |
| `idx_prompt_executions_tenant` | `organization_id` | `btree` | ❌ | — |
| `uq_prompt_executions_organization_id_id` | `organization_id, id` | `btree` | ✅ | — |

### Check Constraints

| Name | Expression |
|---|---|
| `prompt_executions_response_origin_check` | `response_origin IN ('live', 'simulated', 'unknown')` |
| `prompt_executions_status_check` | `status IN ('queued', 'running', 'succeeded', 'failed', 'timed_out', 'cancelled')` |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `prompt_executions_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `prompt_executions_prompt_id_prompt_definitions_id_fk` | `prompt_id` | `prompt_definitions` | `id` | cascade |

---

## Table: `prompt_schedules`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `cron_expression` | `text` | ✅ | ❌ | NULL |
| `enabled` | `boolean` | ✅ | ❌ | `true` |
| `failure_reason` | `text` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `last_execution_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `next_execution_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `prompt_id` | `uuid` | ✅ | ❌ | NULL |
| `schedule_version` | `integer` | ✅ | ❌ | `1` |
| `status` | `text` | ✅ | ❌ | `'IDLE'` |
| `timezone` | `text` | ✅ | ❌ | `'UTC'` |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_prompt_schedules_tenant` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `prompt_schedules_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `prompt_schedules_prompt_id_prompt_definitions_id_fk` | `prompt_id` | `prompt_definitions` | `id` | cascade |

---

## Table: `prompts`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `ORPHAN-TABLE` (LEGACY-CANDIDATE)
- **Consumers:** -

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `brand_id` | `uuid` | ✅ | ❌ | NULL |
| `buying_intent` | `text` | ✅ | ❌ | NULL |
| `category` | `text` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `is_active` | `boolean` | ✅ | ❌ | `true` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `query_text` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `version` | `integer` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_prompts_brand` | `brand_id` | `btree` | ❌ | — |
| `idx_prompts_organization` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `prompts_brand_id_brands_id_fk` | `brand_id` | `brands` | `id` | cascade |
| `prompts_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `recommendation_observations`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `brand_id` | `uuid` | ✅ | ❌ | NULL |
| `category` | `text` | ✅ | ❌ | NULL |
| `confidence_score` | `double precision` | ✅ | ❌ | `0` |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `engine_id` | `text` | ✅ | ❌ | NULL |
| `frequency` | `integer` | ✅ | ❌ | `1` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `metadata` | `jsonb` | ✅ | ❌ | `'{}'::jsonb` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `recommended_action` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_recommendation_obs_brand` | `brand_id` | `btree` | ❌ | — |
| `idx_recommendation_obs_tenant` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `recommendation_observations_brand_id_brands_id_fk` | `brand_id` | `brands` | `id` | cascade |
| `recommendation_observations_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `recommendations`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `ORPHAN-TABLE` (LEGACY-CANDIDATE)
- **Consumers:** -

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `action_plan` | `jsonb` | ✅ | ❌ | NULL |
| `brand_id` | `uuid` | ✅ | ❌ | NULL |
| `category` | `text` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `description` | `text` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `impact_score` | `integer` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `priority` | `text` | ✅ | ❌ | NULL |
| `status` | `text` | ✅ | ❌ | `'open'` |
| `title` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `version` | `integer` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_recommendations_brand` | `brand_id` | `btree` | ❌ | — |
| `idx_recommendations_organization` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `recommendations_brand_id_brands_id_fk` | `brand_id` | `brands` | `id` | cascade |
| `recommendations_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `roles`

- **Ownership Scope:** WORKSPACE_GLOBAL
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (WORKSPACE_GLOBAL)
- **Migration Coverage:** Not applicable (WORKSPACE_GLOBAL)
- **Runtime Enforcement Verification:** Not applicable (WORKSPACE_GLOBAL)
- **Status:** `ORPHAN-TABLE` (LEGACY-CANDIDATE)
- **Consumers:** -

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `hierarchy_rank` | `integer` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `name` | `text` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_roles_name` | `name` | `btree` | ❌ | — |

### Unique Constraints

| Name | Columns | Nulls Not Distinct |
|---|---|---|
| `roles_name_unique` | `name` | ❌ |

---

## Table: `sessions`

- **Ownership Scope:** USER_OWNED
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (USER_OWNED)
- **Migration Coverage:** Not applicable (USER_OWNED)
- **Runtime Enforcement Verification:** Not applicable (USER_OWNED)
- **Status:** `WIRED`
- **Consumers:** `src/app/actions/account.ts`, `src/app/actions/brand-onboarding.ts`, `src/app/actions/workspace.ts`, `src/features/seo/domain/consume-domain-verification-challenge.ts`, `src/services/auth/session.ts`, `tests/isolation/suite.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `expires_at` | `timestamp with time zone` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `ip` | `text` | ❌ | ❌ | NULL |
| `replaced_by` | `uuid` | ❌ | ❌ | NULL |
| `revoked_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `role_snapshot` | `text` | ❌ | ❌ | NULL |
| `token_hash` | `text` | ✅ | ❌ | NULL |
| `user_agent` | `text` | ❌ | ❌ | NULL |
| `user_id` | `text` | ✅ | ❌ | NULL |
| `workspace_id` | `uuid` | ❌ | ❌ | NULL |

### Unique Constraints

| Name | Columns | Nulls Not Distinct |
|---|---|---|
| `sessions_token_hash_unique` | `token_hash` | ❌ |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `sessions_replaced_by_sessions_id_fk` | `replaced_by` | `sessions` | `id` | no action |
| `sessions_user_id_users_id_fk` | `user_id` | `users` | `id` | cascade |
| `sessions_workspace_id_organizations_id_fk` | `workspace_id` | `organizations` | `id` | no action |

---

## Table: `system_configurations`

- **Ownership Scope:** UNRESOLVED
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not evaluated (ownership unresolved)
- **Migration Coverage:** Not evaluated (ownership unresolved)
- **Runtime Enforcement Verification:** Blocked: ownership unresolved; no Global/tenant inference
- **Status:** `ORPHAN-TABLE` (LEGACY-CANDIDATE)
- **Consumers:** -

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `category` | `text` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `is_encrypted` | `boolean` | ✅ | ❌ | `false` |
| `key` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `value` | `text` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_system_configurations_key` | `key` | `btree` | ❌ | — |

### Unique Constraints

| Name | Columns | Nulls Not Distinct |
|---|---|---|
| `system_configurations_key_unique` | `key` | ❌ |

---

## Table: `technical_audits`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/app/api/v1/optimization/technical/route.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `categories` | `jsonb` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ❌ | ❌ | `NOW()` |
| `critical_issues` | `jsonb` | ✅ | ❌ | NULL |
| `grade` | `text` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `pages_analyzed` | `integer` | ✅ | ❌ | NULL |
| `performance_metrics` | `jsonb` | ✅ | ❌ | NULL |
| `quick_wins` | `jsonb` | ✅ | ❌ | NULL |
| `technical_score` | `integer` | ✅ | ❌ | NULL |
| `url` | `text` | ✅ | ❌ | NULL |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `technical_audits_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `tenant_quotas`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/billing/services/subscription-service.ts`, `src/features/public-api/services/api-quota-service.ts`, `tests/features/public-api/public-api.test.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `credits_balance` | `integer` | ✅ | ❌ | `0` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `max_brands` | `integer` | ✅ | ❌ | NULL |
| `max_crawl_jobs_per_day` | `integer` | ✅ | ❌ | NULL |
| `max_observations_per_month` | `integer` | ✅ | ❌ | NULL |
| `max_prompts` | `integer` | ✅ | ❌ | NULL |
| `max_users` | `integer` | ✅ | ❌ | NULL |
| `monthly_cost_limit_usd` | `integer` | ✅ | ❌ | NULL |
| `monthly_token_limit` | `integer` | ✅ | ❌ | NULL |
| `tenant_id` | `uuid` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `used_crawl_jobs_today` | `integer` | ✅ | ❌ | `0` |
| `used_observations_this_month` | `integer` | ✅ | ❌ | `0` |
| `used_tokens_this_month` | `integer` | ✅ | ❌ | `0` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_tenant_quotas_tenant` | `tenant_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `tenant_quotas_tenant_id_organizations_id_fk` | `tenant_id` | `organizations` | `id` | cascade |

---

## Table: `tenant_subscriptions`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/billing/services/subscription-service.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `billing_cycle` | `text` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `currency` | `text` | ✅ | ❌ | `'USD'` |
| `end_date` | `timestamp with time zone` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `plan` | `text` | ✅ | ❌ | NULL |
| `price_amount` | `integer` | ✅ | ❌ | NULL |
| `start_date` | `timestamp with time zone` | ✅ | ❌ | NULL |
| `status` | `text` | ✅ | ❌ | NULL |
| `tenant_id` | `uuid` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_tenant_subscriptions_tenant` | `tenant_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `tenant_subscriptions_tenant_id_organizations_id_fk` | `tenant_id` | `organizations` | `id` | cascade |

---

## Table: `topics`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `description` | `text` | ❌ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `language` | `text` | ✅ | ❌ | `'en'` |
| `name` | `text` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `parent_topic_id` | `uuid` | ❌ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `version` | `integer` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_topics_id_organization_id_fk` | `id, organization_id` | `btree` | ✅ | — |
| `idx_topics_name_org` | `organization_id, name` | `btree` | ✅ | `deleted_at IS NULL` |
| `idx_topics_organization` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `topics_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `topics_parent_topic_id_topics_id_fk` | `parent_topic_id` | `topics` | `id` | set null |

---

## Table: `topics_entities`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/features/ai-intelligence/repositories/index.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `entity_id` | `uuid` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `topic_id` | `uuid` | ✅ | ❌ | NULL |

### Composite Primary Keys

| Name | Columns |
|---|---|
| `topics_entities_topic_id_entity_id_pk` | `topic_id, entity_id` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_topics_entities_entity_id_org_id_fk` | `entity_id, organization_id` | `btree` | ❌ | — |
| `idx_topics_entities_org` | `organization_id` | `btree` | ❌ | — |
| `idx_topics_entities_topic_id_org_id_fk` | `topic_id, organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `topics_entities_entity_id_org_id_fkey` | `entity_id, organization_id` | `entities` | `id, organization_id` | cascade |
| `topics_entities_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |
| `topics_entities_topic_id_org_id_fkey` | `topic_id, organization_id` | `topics` | `id, organization_id` | cascade |

---

## Table: `user_brand_readiness`

- **Ownership Scope:** USER_OWNED
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (USER_OWNED)
- **Migration Coverage:** Not applicable (USER_OWNED)
- **Runtime Enforcement Verification:** Not applicable (USER_OWNED)
- **Status:** `WIRED`
- **Consumers:** `src/app/actions/brand-readiness.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `confirmed_at` | `timestamp with time zone` | ✅ | ❌ | `now()` |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `now()` |
| `data` | `jsonb` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `now()` |
| `user_id` | `text` | ✅ | ✅ | NULL |
| `version` | `integer` | ✅ | ❌ | `1` |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `user_brand_readiness_user_id_users_id_fk` | `user_id` | `users` | `id` | cascade |

---

## Table: `user_credentials`

- **Ownership Scope:** USER_OWNED
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (USER_OWNED)
- **Migration Coverage:** Not applicable (USER_OWNED)
- **Runtime Enforcement Verification:** Not applicable (USER_OWNED)
- **Status:** `WIRED`
- **Consumers:** `src/app/actions/account.ts`, `src/app/actions/auth.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `algorithm` | `text` | ✅ | ❌ | `'scrypt'` |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `failed_attempts` | `integer` | ✅ | ❌ | `0` |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `locked_until` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `params` | `jsonb` | ✅ | ❌ | NULL |
| `password_hash` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `user_id` | `text` | ✅ | ❌ | NULL |

### Unique Constraints

| Name | Columns | Nulls Not Distinct |
|---|---|---|
| `user_credentials_user_id_unique` | `user_id` | ❌ |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `user_credentials_user_id_users_id_fk` | `user_id` | `users` | `id` | cascade |

---

## Table: `user_profiles`

- **Ownership Scope:** USER_OWNED
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (USER_OWNED)
- **Migration Coverage:** Not applicable (USER_OWNED)
- **Runtime Enforcement Verification:** Not applicable (USER_OWNED)
- **Status:** `WIRED`
- **Consumers:** `src/app/actions/auth.ts`, `src/services/auth/session.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `now()` |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `now()` |
| `user_id` | `text` | ✅ | ✅ | NULL |
| `username` | `text` | ✅ | ❌ | NULL |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_user_profiles_lower_username` | `lower("username")` | `btree` | ✅ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `user_profiles_user_id_users_id_fk` | `user_id` | `users` | `id` | cascade |

---

## Table: `users`

- **Ownership Scope:** USER_OWNED
- **RLS Policies Declared:** None
- **Tenant RLS Policy Coverage:** Not applicable (USER_OWNED)
- **Migration Coverage:** Not applicable (USER_OWNED)
- **Runtime Enforcement Verification:** Not applicable (USER_OWNED)
- **Status:** `WIRED`
- **Consumers:** `scripts/auth/grant-super-admin.ts`, `src/app/actions/account.ts`, `src/app/actions/auth.ts`, `src/app/actions/workspace.ts`, `src/services/auth/session.ts`, `src/services/auth/workspace-admin-invariant.ts`, `src/services/auth/workspace-locks.ts`, `tests/isolation/suite.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `email` | `text` | ✅ | ❌ | NULL |
| `email_verified_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `id` | `text` | ✅ | ✅ | NULL |
| `name` | `text` | ✅ | ❌ | NULL |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_users_lower_email` | `lower("email")` | `btree` | ✅ | — |

### Unique Constraints

| Name | Columns | Nulls Not Distinct |
|---|---|---|
| `users_email_unique` | `email` | ❌ |

---

## Table: `visibility_scores`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `ORPHAN-TABLE` (LEGACY-CANDIDATE)
- **Consumers:** -

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `avg_position` | `double precision` | ❌ | ❌ | NULL |
| `brand_id` | `uuid` | ✅ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `engine_id` | `uuid` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `net_sentiment` | `double precision` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `overall_score` | `integer` | ✅ | ❌ | NULL |
| `presence_rate` | `double precision` | ✅ | ❌ | NULL |
| `recorded_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `version` | `integer` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_visibility_scores_brand` | `brand_id` | `btree` | ❌ | — |
| `idx_visibility_scores_organization` | `organization_id` | `btree` | ❌ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `visibility_scores_brand_id_brands_id_fk` | `brand_id` | `brands` | `id` | cascade |
| `visibility_scores_engine_id_ai_engines_id_fk` | `engine_id` | `ai_engines` | `id` | cascade |
| `visibility_scores_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---

## Table: `websites`

- **Ownership Scope:** ORGANIZATION_SCOPED
- **RLS Policies Declared:** 4 policy objects
- **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE)
- **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal)
- **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite
- **Status:** `WIRED`
- **Consumers:** `src/app/actions/brand-onboarding.ts`, `src/app/actions/brand-profile.ts`, `src/app/actions/seo-domain-verification.ts`, `src/app/actions/workspace.ts`, `src/features/ai-intelligence/repositories/index.ts`, `src/features/seo/domain/consume-domain-verification-challenge.ts`, `tests/features/admin/tenant-isolation-behavior.test.ts`, `tests/isolation/aeo-persistence-integrity.ts`, `tests/isolation/suite.ts`, `tests/isolation/workspace-website-integrity.ts`, `tests/unit/core/tenant-context/system-mode-bypass.test.ts`

### Columns

| Name | Type | Not Null | Primary Key | Default |
|---|---|---|---|---|
| `cms_type` | `text` | ❌ | ❌ | NULL |
| `created_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `created_by` | `text` | ✅ | ❌ | `'system'` |
| `deleted_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `domain` | `text` | ✅ | ❌ | NULL |
| `id` | `uuid` | ✅ | ✅ | `gen_random_uuid()` |
| `last_analyzed_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `last_crawled_at` | `timestamp with time zone` | ❌ | ❌ | NULL |
| `normalized_url` | `text` | ✅ | ❌ | NULL |
| `organization_id` | `uuid` | ✅ | ❌ | NULL |
| `status` | `text` | ✅ | ❌ | `'active'` |
| `updated_at` | `timestamp with time zone` | ✅ | ❌ | `NOW()` |
| `updated_by` | `text` | ✅ | ❌ | `'system'` |
| `version` | `integer` | ✅ | ❌ | `1` |

### Indexes

| Name | Columns | Method | Unique | Predicate |
|---|---|---|---|---|
| `idx_websites_domain` | `domain` | `btree` | ✅ | — |
| `idx_websites_id_organization_id_fk` | `id, organization_id` | `btree` | ✅ | — |
| `idx_websites_organization` | `organization_id` | `btree` | ✅ | — |

### Foreign Keys

| Name | Columns | Foreign Table | Foreign Columns | On Delete |
|---|---|---|---|---|
| `websites_organization_id_organizations_id_fk` | `organization_id` | `organizations` | `id` | cascade |

---


## Summary
- Total Tables: 74
- WIRED Tables: 63
- ORPHAN-TABLE (LEGACY-CANDIDATE) Tables: 11
