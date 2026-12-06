// Auto-generated metadata index for navigation and search
export interface DocMeta {
  slug: string;
  titleEn: string;
  titleFa: string;
  category: string;
  categoryFa?: string;
  snippet: string;
}

export const DOCS_INDEX: DocMeta[] = [
  {
    slug: "product",
    titleEn: "OXENN Documentation",
    titleFa: "OXENN Documentation",
    category: "product",
    categoryFa: "Product",
    snippet: `# OXENN Documentation  This documentation describes the OXENN product, its target architecture, user-facing behavior, APIs, services, security boundaries, and the implementation evidence available in the repository.  ## Canonical product and MVP authorities  - [MVP Product Specification](./product/OXENN_MVP_PRODUCT_SPECIFICATION.md): current owner-approved product scope and acceptance criteria. - [MVP Engineering Baseline](./project/MVP_ENGINEERING_BASELINE.md): code-level implementation mapping`
  },
  {
    slug: "api",
    titleEn: "API Documentation",
    titleFa: "API Documentation",
    category: "api",
    categoryFa: "API",
    snippet: `# API Documentation  This section describes the application's API surface.  ## Status Dictionary - **Implemented**: API endpoint is verified and functional. - **Partial**: API endpoint is in development or missing edge case handling. - **Planned**: Endpoint is not currently implemented.  ## Overview  Developer API endpoints under \`src/app/api/v1/\` utilize the \`authorizeApiRequest\` function to securely resolve user and tenant contexts, prioritizing validated server sessions over client-provided r`
  },
  {
    slug: "CACHING_AND_COST_CONTROL",
    titleEn: "Caching & AI Cost Governance Architecture",
    titleFa: "Caching & AI Cost Governance Architecture",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Caching & AI Cost Governance Architecture  This document specifies the technical design, contracts, and security boundaries implemented for application-level caching, request deduplication, and AI cost/budget governance on the **seorchable** platform.  ---  ## 1. Caching Layer Architecture  The platform employs a provider-independent caching hierarchy that isolates business layers from future backend storage adapters (such as Redis or Upstash).  \`\`\` Application / Domain Services           │   `
  },
  {
    slug: "DASHBOARD_SHELL_ARCHITECTURE",
    titleEn: "Seorchable — Dashboard Shell Architecture & Specification",
    titleFa: "Seorchable — Dashboard Shell Architecture & Specification",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Seorchable — Dashboard Shell Architecture & Specification  > **Status — partially superseded (2026-11-16):** The navigation taxonomy, menu hierarchy, account-menu placement, and other owner-controlled dashboard information-architecture decisions in this document are historical. They must not override [the current owner-approved frontend requirements](./FRONTEND_OWNER_REQUIREMENTS_2026-11-16.md). The remaining technical guidance is retained only where it does not conflict with that owner decisi`
  },
  {
    slug: "OBSERVABILITY_AND_GOVERNANCE",
    titleEn: "Observability & Cost Governance Architecture Reference",
    titleFa: "Observability & Cost Governance Architecture Reference",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Observability & Cost Governance Architecture Reference  This document defines the architectural specification, environment configurations, and security/isolation properties established for request-scoped context propagation, trace sampling, decoupled latency metrics, and AI cost warning thresholds on the **seorchable** platform.  ---  ## 1. Request Context & Async Context Propagation  For advanced request-scoped context tracing without manually prop-drilling identifiers through business servic`
  },
  {
    slug: "OXENN_PRODUCT_ARCHITECTURE",
    titleEn: "OXENN Product Architecture — Architecture-Aligned Remediation Baseline",
    titleFa: "OXENN Product Architecture — Architecture-Aligned Remediation Baseline",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# OXENN Product Architecture — Architecture-Aligned Remediation Baseline  **Product:** OXENN   **Product identity:** OXENN   **Status:** Approved working architecture baseline for repository remediation   **Revision date:** 2026-11-07   **Source architecture:** \`DiabloNova/oxenn_documents/product_architecture.md\` (main)   **Repository baseline:** \`DiabloNova/oxenn\` main at \`7bd2b6ba04e18abbcaf772fac63f29c465a45a42\`   **Scope:** Product, commercial, application, intelligence, data, execution, sec`
  },
  {
    slug: "architecture",
    titleEn: "OXENN Architecture Documentation",
    titleFa: "OXENN Architecture Documentation",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# OXENN Architecture Documentation  This section describes the technical architecture of OXENN. It documents the intended architecture and the structures present in the repository; it does not by itself certify production readiness.  ## Status dictionary  - **Planned:** target architecture or requirement with no complete implementation evidence. - **In progress:** implementation exists but the required workflow or boundary is incomplete. - **Implemented:** repository code exists for the describe`
  },
  {
    slug: "SITEMAP_AND_ROUTE_SPECIFICATION",
    titleEn: "Seorchable — Sitemap, Route Architecture & Legacy Redirect Specification",
    titleFa: "Seorchable — Sitemap, Route Architecture & Legacy Redirect Specification",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Seorchable — Sitemap, Route Architecture & Legacy Redirect Specification  **Execution Phase:** Phase 1 — Target Product Architecture **Task ID:** 1.1 **Execution Agent:** Jules **Document Version:** 1.0.0 **Date:** August 2026 **Status:** Authoritative Specification (Read-Only Planning Blueprint)  ---  ## 1. Executive Summary  This document establishes the canonical sitemap, route architecture, and redirect policy for the **Seorchable** SaaS platform. It acts as the single source of truth for `
  },
  {
    slug: "architecture",
    titleEn: "Database Architecture",
    titleFa: "Database Architecture",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Database Architecture  This directory contains technical specifications and decisions regarding the PostgreSQL persistence layer.  ## Available Documents - [Migration Strategy](./migration-strategy.md) - [Reconciliation Report](./reconciliation-report.md) - [Tenant Context Spec](./tenant-context-spec.md) `
  },
  {
    slug: "connection-pooling",
    titleEn: "PostgreSQL connection pool budgeting",
    titleFa: "PostgreSQL connection pool budgeting",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# PostgreSQL connection pool budgeting  Oxenn creates process-local PostgreSQL pools. A pool maximum applies to one Node.js process; it is not a deployment-wide or Neon-project-wide limit. Every application replica (and every separately running worker process) creates its own pool instances.  ## Workspace and worker pools  The Workspace runtime and crawl worker can create up to three independent pools: the ordinary Workspace pool and crawl dispatcher pool target \`DATABASE_URL\`; the authenticator`
  },
  {
    slug: "data-lifecycle",
    titleEn: "Database data lifecycle and retention",
    titleFa: "Database data lifecycle and retention",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Database data lifecycle and retention  Oxenn's database currently contains several different data classes. They must not share one blanket retention rule: operational leases, expiring cache entries, product evidence, vector data, and security audit records have different correctness and compliance requirements.  ## Current schema findings  | Data class | Current evidence | Safe conclusion | |---|---|---| | Crawl cache | crawl_cache has expires_at; its current unique index is on tenant_id, cach`
  },
  {
    slug: "migration-strategy",
    titleEn: "Relational Database Migration Strategy",
    titleFa: "Relational Database Migration Strategy",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Relational Database Migration Strategy  This specification details the canonical schema modeling, migration execution, and deployment strategy for the AI Visibility Intelligence relational schema.  ---  ## 1. Migration Tech Stack  We utilize **Drizzle ORM** paired with **Drizzle Kit** for schema modeling, SQL generation, schema diffing, and programmatic migration execution.  \`\`\`  [Canonical Drizzle Schema] (database/schema/index.ts)          │          ▼  (pnpm run db:generate / drizzle-kit ge`
  },
  {
    slug: "performance-testing",
    titleEn: "Database performance smoke testing",
    titleFa: "Database performance smoke testing",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Database performance smoke testing  Oxenn has a manual and pull-request-triggered performance smoke workflow that runs against a disposable PostgreSQL service inside GitHub Actions. It does not connect to Neon, Production, or any configured application database.  ## What it runs  1. The repository's existing tenant-isolation suite runs first against the local PostgreSQL service. 2. The benchmark creates a uniquely named temporary schema and a synthetic 10,000-row dataset. 3. It measures indexe`
  },
  {
    slug: "query-telemetry",
    titleEn: "Privacy-safe database query telemetry",
    titleFa: "Privacy-safe database query telemetry",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Privacy-safe database query telemetry  Oxenn's PostgreSQL client can emit structured query and pool-acquisition telemetry without logging SQL text, bind parameters, connection strings, tenant IDs, or error messages. Telemetry is disabled by default.  ## Enablement  Set \`DATABASE_QUERY_TELEMETRY_ENABLED=true\` only in an environment whose log retention and access controls have been reviewed. The \`.env.example\` default is \`false\`. Disabling the flag stops telemetry emission while leaving query ex`
  },
  {
    slug: "reconciliation-report",
    titleEn: "Database Reconciliation Report & Implementation Plan",
    titleFa: "Database Reconciliation Report & Implementation Plan",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Database Reconciliation Report & Implementation Plan  **Date:** August 2024 **Scope:** Reconstruct Database Source of Truth, Drizzle ORM Canonical Schema, and Migration Pipeline   > **HISTORICAL SNAPSHOT — NOT THE CURRENT RLS CONTRACT** > This report records the repository state and Drizzle snapshot reviewed in August 2024. Its 51/19 policy split and table classifications below are retained as historical evidence only and are superseded by the current [Canonical Data Contract](../../database/canonical-data-contract.md)`
  },
  {
    slug: "tenant-context-spec",
    titleEn: "PostgreSQL Row Level Security (RLS) & Tenant Context Specification",
    titleFa: "PostgreSQL Row Level Security (RLS) & Tenant Context Specification",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# PostgreSQL Row Level Security (RLS) & Tenant Context Specification  This document details the architecture, configuration, and security guarantees achieved by implementing PostgreSQL Row Level Security (RLS) for tenant isolation across the application database schema.  ---  ## 1. Architectural Overview  To ensure zero-trust tenant isolation, the database layer implements real PostgreSQL Row Level Security. Every database table owned by a tenant contains a tenant partition identifier (\`organiza`
  },
  {
    slug: "ADMIN_ARCHITECTURE",
    titleEn: "Admin Module Architectural Blueprint",
    titleFa: "Admin Module Architectural Blueprint",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Admin Module Architectural Blueprint  This document details the software architecture of the **Enterprise Administrative Bounded Context** of the AI Visibility Intelligence Platform SaaS.  ## Bounded Context & Isolation Invariant  The Admin module is designed as a completely independent bounded context under \`src/features/admin/\`. It maintains 100% decoupling from customer-facing tenant workspaces, except through explicitly published domain interfaces and shared schemas.  \`\`\` ┌────────────────`
  },
  {
    slug: "AI_CITATION_INTELLIGENCE_ARCHITECTURE",
    titleEn: "AI Citation Intelligence Architecture",
    titleFa: "AI Citation Intelligence Architecture",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# AI Citation Intelligence Architecture  This document specifies the technical design, entity-relationship structures, classification rules, quality evaluation algorithms, and trend telemetry metrics implemented by the **AI Citation Intelligence Layer** (Task 5.2).  ---  ## 1. Citation Occurrence vs. Citation Source  To prevent historical overwrites and compile precise temporal metrics, the architecture maintains a strict separation between individual occurrences and their unique normalized sour`
  },
  {
    slug: "AI_PIPELINE_ARCHITECTURE",
    titleEn: "AI Processing Pipeline Architecture",
    titleFa: "AI Processing Pipeline Architecture",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# AI Processing Pipeline Architecture  This document describes the processing boundaries for extraction, canonical resolution, and evidence promotion.  ## 1. Pipeline stages  1. **Extraction:** configured model providers extract candidate entities and relationships from source text. 2. **Evidence persistence:** \`kg_entities\` and \`kg_relationships\` retain extracted observations and source-chunk provenance under the active tenant. 3. **Canonical resolution:** trimmed, case-insensitive exact-name p`
  },
  {
    slug: "AI_PROMPT_INTELLIGENCE_ARCHITECTURE",
    titleEn: "AI Prompt Intelligence Architecture",
    titleFa: "AI Prompt Intelligence Architecture",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# AI Prompt Intelligence Architecture  This document specifies the technical design, state transitions, variable rendering, and competitor position analysis implemented by the **AI Prompt Intelligence Layer** (Task 5.1).  ---  ## 1. Core Architecture & Alignment  The Prompt Intelligence Layer extends Task 5.0 (AI Visibility Core) to provide persistent, multi-tenant isolated prompt parameterization, execution, cron-scheduling, and side-by-side model comparison.  The data pipeline operates as foll`
  },
  {
    slug: "AI_VISIBILITY_ENGINE_ARCHITECTURE",
    titleEn: "AI Visibility Engine Architecture",
    titleFa: "AI Visibility Engine Architecture",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# AI Visibility Engine Architecture  This document specifies the technical architecture, domain models, and scoring equations of the production-grade **AI Visibility Audit Engine** (Task 5.0).  ---  ## 1. Core Distinctions  A key architectural design principle is the strict separation of conversational retrieval indicators. We explicitly differentiate between these five concepts:  1. **Mention:** The simple lexical presence of a brand's name, localized spellings, or aliases within the text block`
  },
  {
    slug: "APPLICATION_LAYER",
    titleEn: "Application Layer Design Specification",
    titleFa: "Application Layer Design Specification",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Application Layer Design Specification  This document outlines the design and responsibilities of the Application Layer inside the AI Visibility Intelligence Engine.  ---  ## 1. Architectural Role  The Application Layer is the orchestrator of use-cases. It sits directly between the API entry boundary and the Domain Layer, enforcing: - **No Domain Leakage**: Raw Domain Entities never cross the API threshold. They are mapped into strongly-typed Data Transfer Objects (DTOs) prior to leaving the b`
  },
  {
    slug: "ARCHITECTURE",
    titleEn: "Clean & Multi-Tenant Architecture Specification",
    titleFa: "Clean & Multi-Tenant Architecture Specification",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Clean & Multi-Tenant Architecture Specification  This document details the modular layout and patterns implemented under **Phase 7C.1** to support infinite horizontal scaling and future-proof enterprise security.  ---  ## 1. Enterprise Layered Architecture  The module is structured into distinct, decoupled boundaries following the Clean Architecture pattern:  \`\`\`   ┌────────────────────────────────────────────────────────┐   │                   Application / UI Layer               │   │       `
  },
  {
    slug: "AUDIT_DESIGN",
    titleEn: "Immutable Administrative Audit Trail",
    titleFa: "Immutable Administrative Audit Trail",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Immutable Administrative Audit Trail  This document details the system design of the immutable audit logging module within the administrative context.  ## Audit Record Schema  Each record captured by the audit tracker contains:  - \`id\`: Globally unique UUID trace identifier. - \`timestamp\`: ISO-8601 server timestamp. - \`actorId\` & \`actorEmail\`: Unambiguous identity of the acting administrator. - \`actorRole\`: Role context of the administrator. - \`action\`: Specific state change string (e.g., \`TEN`
  },
  {
    slug: "CQRS_DESIGN",
    titleEn: "Command Query Responsibility Segregation (CQRS) Design",
    titleFa: "Command Query Responsibility Segregation (CQRS) Design",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Command Query Responsibility Segregation (CQRS) Design  This document details the CQRS design pattern used to separate writes (State Mutation) from reads (State Materialization).  ---  ## 1. Segregation Concept  To scale search visibility ingestion separately from rich analytics dashboards, we divide use-cases into:  1. **Commands (Write Store)**:    - Optimized for safety, constraints, and relational consistency.    - Triggers state shifts and emits events.    - Executed via \`ApplicationComma`
  },
  {
    slug: "CRAWL_ACQUISITION",
    titleEn: "Crawl acquisition",
    titleFa: "Crawl acquisition",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Crawl acquisition  The acquisition feature separates request validation, durable scheduling, and provider execution. A request is normalized, policy-checked, and SSRF validated before a job is created or a provider is selected. The internal provider uses the pinned-DNS \`safeFetch\` client and performs bounded, non-browser HTML traversal. The Firecrawl adapter is isolated under \`infrastructure/providers/firecrawl/\`; Firecrawl SDK types do not cross into the domain.  ## Domain and providers  \`Cra`
  },
  {
    slug: "DATA_FLOW",
    titleEn: "Data Flow & Pipelines",
    titleFa: "Data Flow & Pipelines",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Data Flow & Pipelines  This document maps the sequential lifecycles and pipelines of the AI Visibility Intelligence Engine.  ---  ## 1. AI Observation Ingestion Lifecycle  This pipeline details how incoming LLM query captures flow into calculated analytics and triggers autonomous recovery actions.  \`\`\`  [AI Agent Engine]         │ Executes Search Query         ▼  [Raw JSON Payload]         │         ▼  [ObservationService.processObservation()]         │         ├─► 1. Save Raw Observation     `
  },
  {
    slug: "DEPENDENCY_INJECTION",
    titleEn: "Dependency Injection and IoC Container",
    titleFa: "Dependency Injection and IoC Container",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Dependency Injection and IoC Container  This document outlines the design of our lightweight Inversion of Control (IoC) dependency container.  ## Container Design  The \`DependencyContainer\` class acts as the centralized registry for all infrastructure and application services.  \`\`\`typescript import { container } from "@/core/container";  // Resolve Postgres Repository const tenantRepo = container.resolve<ITenantRepository>("TenantRepository");  // Resolve Client gateway const apiClient = conta`
  },
  {
    slug: "DOMAIN_MODEL",
    titleEn: "Domain Model Design Specification",
    titleFa: "Domain Model Design Specification",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Domain Model Design Specification  This document details the Domain-Driven Design (DDD) model established for the **AI Visibility Intelligence Engine (Phase 7C.1)**.  ---  ## 1. Domain Architectural Paradigms  This domain operates on strict **Domain-Driven Design (DDD)** principles to separate technical details (database, controllers, API) from the underlying core business rules of Answer Engine Optimization (AEO) and Generative Engine Optimization (GEO).  \`\`\`    ┌─────────────────────────────`
  },
  {
    slug: "EVENT_ARCHITECTURE",
    titleEn: "Event-Driven Architecture (EDA) Blueprint",
    titleFa: "Event-Driven Architecture (EDA) Blueprint",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Event-Driven Architecture (EDA) Blueprint  This specification details our distributed, asynchronous messaging design built on eventual consistency and correlation trace headers.  ---  ## 1. Tracing & Context Propagation  Every Domain Event published contains a mandatory, structured \`metadata\` block carrying trace properties:  - **eventId**: A unique identifier for auditability and deduplication. - **organizationId**: Strict tenant partition key, ensuring events are routed to proper tenant stre`
  },
  {
    slug: "EVENT_PIPELINE",
    titleEn: "Domain and Audit Event Pipelines",
    titleFa: "Domain and Audit Event Pipelines",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Domain and Audit Event Pipelines  This document details the system design of the asynchronous Event pipeline and immutable Audit trail.  ## Dual Event Dispatch  Every administrative action triggers two distinct pipeline streams:  1. **Domain Events**: Dispatched asynchronously to eventual-consistency consumers (e.g., triggering crawler processes or email schedules).    - \`TenantCreatedEvent\`    - \`TenantSuspendedEvent\`    - \`AdminUserCreatedEvent\`    - \`FeatureFlagChangedEvent\`    - \`AIProvide`
  },
  {
    slug: "FUTURE_EVOLUTION",
    titleEn: "Future Platform Evolution Guidelines",
    titleFa: "Future Platform Evolution Guidelines",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Future Platform Evolution Guidelines  This document outlines the clear technical roadmap for integrating Drizzle ORM, orchestrating background processing agents, and scaling to billions of daily tracked queries.  ---  ## 1. Drizzle ORM Schema Integration  To implement production SQL persistence, follow these steps to link the database schemas:  1. **Schema Translation**: Map the schemas defined in \`database/schema/*.ts\` into Drizzle syntax.    Example \`database/schema/brand.ts\`:    \`\`\`typescri`
  },
  {
    slug: "INFRASTRUCTURE_ARCHITECTURE",
    titleEn: "Infrastructure and Services Architecture",
    titleFa: "Infrastructure and Services Architecture",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Infrastructure and Services Architecture  This document describes the **SaaS Platform Operations Infrastructure Architecture**, connecting domain entities to PostgreSQL repositories, in-memory caching, and event-driven backbones.  ## Architectural Layout  \`\`\`                         ┌──────────────────────────────────┐                         │       CQRS Handlers / API        │                         └────────────────┬─────────────────┘                                          │             `
  },
  {
    slug: "KNOWLEDGE_GRAPH_DESIGN",
    titleEn: "Semantic Knowledge Graph Architecture Design",
    titleFa: "Semantic Knowledge Graph Architecture Design",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Semantic Knowledge Graph Architecture Design  This document defines the authoritative domain graph and the extracted evidence graph. They are related through an explicit, tenant-scoped resolution contract; they are not interchangeable stores.  ## 1. Source of truth and graph boundaries  - **Canonical domain graph — \`entities\` and \`entity_relationships\`:** the authoritative identity and relationship model owned by an Organization. Domain services and user-facing graph queries read this model. -`
  },
  {
    slug: "OPERATION_SCOPE_MAPPING",
    titleEn: "Website Operation and Optimization Scope Mapping",
    titleFa: "Website Operation and Optimization Scope Mapping",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Website Operation and Optimization Scope Mapping  **Status:** Stage 3 inventory and domain mapping — owner-aligned revision, 2026-12-05   **Canonical contract:** [Workspace–Website Domain Contract](./WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md)   **Baseline:** \`main@54cafdc7813b2581130764e9c739091e1cd1923e\`  This document maps the operation and result shapes that exist in the repository. It distinguishes Website-scoped work from Brand-scoped intelligence, infrastructure jobs, source ingestion, and de`
  },
  {
    slug: "OPTIMIZATION_SCOPE_CONTRACT",
    titleEn: "Optimization Scope and Operation Run Contract",
    titleFa: "Optimization Scope and Operation Run Contract",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Optimization Scope and Operation Run Contract  **Status:** Stage 3 domain contract — owner-aligned revision, 2026-12-05   **Canonical domain:** [Workspace–Website Domain Contract](./WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md)   **Applies to:** Website-scoped operations in the Workspace database   **Tenant root:** \`organizations\` (Workspace)   **Implementation note:** This is a contract, not evidence that OperationRun persistence or every database invariant is already implemented.  **Workspace–Websit`
  },
  {
    slug: "PERSISTENCE_MODEL",
    titleEn: "Relational Database Persistence Model",
    titleFa: "Relational Database Persistence Model",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Relational Database Persistence Model  This document details the PostgreSQL table structures, query optimizations, soft deletion strategy, and optimistic concurrency locks.  ## UUID Entity Persistence  Every record persisted across the administrative subsystem uses globally unique UUID primary keys.  ## Optimistic Concurrency Control  Optimistic Locking is enforced on all state updates to prevent concurrency conflicts or racing administrative commands:  - Each table (e.g., \`brands\`, \`feature_flags\`,`
  },
  {
    slug: "PLATFORM_MONITORING",
    titleEn: "Platform Monitoring and Telemetry Design",
    titleFa: "Platform Monitoring and Telemetry Design",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Platform Monitoring and Telemetry Design  This document describes how our system tracks operational health, background worker status, and external AI adapters.  ## Health Probes  The \`SystemOperationsConsole\` runs real-time diagnostic checks across four core infrastructural vectors:  1. **Transactional DB Latency**: Check connection pool response times. 2. **Redis Message Queue**: Evaluate backlog and processing queue sizes. 3. **ElasticSearch Indexes**: Check hybrid and full-text search avail`
  },
  {
    slug: "architecture",
    titleEn: "Feature Architectures",
    titleFa: "Feature Architectures",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Feature Architectures  This directory contains architectural documentation specific to feature domains and services, originally co-located with the source code.  These documents outline domain models, service boundaries, event pipelines, and AI intelligence pipeline structures.  ## Cross-cutting domain contracts  - [Optimization Scope and Operation Run Contract](./OPTIMIZATION_SCOPE_CONTRACT.md) — Stage 3 contract for Website-scoped operation runs, whole-website/single-page/selected-pages targ`
  },
  {
    slug: "SERVICE_BOUNDARIES",
    titleEn: "Service Boundaries & Use Cases",
    titleFa: "Service Boundaries & Use Cases",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Service Boundaries & Use Cases  This document describes the clear responsibilities, inputs, and outputs of the service layer interfaces.  ---  ## 1. Boundary Matrix  Every Service has a singular, unified domain of responsibility. Cross-domain actions are handled through composition or event-driven listeners.  | Service Name | Primary Boundary | Dependencies | Key Use Cases | | :--- | :--- | :--- | :--- | | **ObservationService** | AI response ingestion & prompt tracking | \`IObservationReposito`
  },
  {
    slug: "TENANT_OPERATIONS",
    titleEn: "Tenant Operations Guide",
    titleFa: "Tenant Operations Guide",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# Tenant Operations Guide  This document describes the administrative operations supporting multi-tenant lifecycle states, limits, and quotas.  ## Lifecycle States  - **Active**: The tenant runs normal crawl jobs, executes prompts, and accesses standard features. - **Suspended**: The tenant cannot process new crawl jobs or access features, but their database schemas and configurations are kept intact. - **Archived**: The tenant is soft-deleted, removing active schedules and preparing records for`
  },
  {
    slug: "WORKSPACE_WEBSITE_DOMAIN_CONTRACT",
    titleEn: "OXENN Workspace–Website Domain Contract",
    titleFa: "OXENN Workspace–Website Domain Contract",
    category: "architecture",
    categoryFa: "Architecture",
    snippet: `# OXENN Workspace–Website Domain Contract  **Status:** Owner-approved domain direction; documentation baseline updated 2026-12-05   **Repository baseline reviewed:** \`main@54cafdc7813b2581130764e9c739091e1cd1923e\`   **Related records:** Stele \`KNOW-139\`, \`DOC-99\`, \`TASK-106\`, \`DOC-140\`   **Implementation status:** Contract only. This document does not assert that every invariant is already enforced by the current schema or runtime.  ## 1. Canonical decision  OXENN has no Project domain entity. D`
  },
  {
    slug: "business",
    titleEn: "اسناد کسب‌وکار و جذب سرمایه OXENN",
    titleFa: "اسناد کسب‌وکار و جذب سرمایه OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# اسناد کسب‌وکار و جذب سرمایه OXENN  **وضعیت:** اسناد راهبردی فاز صفر، بسته پایه سرمایه‌گذار و بسته تکمیلی آمادگی جذب سرمایه تهیه شده‌اند؛ هنوز برای ارسال بیرونی تأیید نشده‌اند.   **تاریخ بازبینی:** ۲۰۲۶-۱۲-۰۳   **زبان مرجع:** فارسی | **زبان ثانویه:** انگلیسی | **مرحله:** Pre-Seed  این بخش مرجع راهبرد کسب‌وکار، ورود به بازار، مدل درآمدی و جذب سرمایه OXENN است. مستندات کسب‌وکار از مشخصات محصول و شواهد فنی جدا نگه داشته می‌شوند، اما باید با آن‌ها سازگار باشند.  ## تصمیم‌های مبنا - بازار ورود اولیه`
  },
  {
    slug: "01-business-model-and-pricing-hypotheses.fa",
    titleEn: "مدل کسب‌وکار و فرضیه‌های قیمت‌گذاری OXENN",
    titleFa: "مدل کسب‌وکار و فرضیه‌های قیمت‌گذاری OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# مدل کسب‌وکار و فرضیه‌های قیمت‌گذاری OXENN  **نسخه:** 1.0   **تاریخ:** ۳ دسامبر ۲۰۲۶   **وضعیت:** چارچوب تصمیم و فرضیه؛ قیمت و مدل درآمدی نهایی نشده است   **مرجع محصول:** OXENN MVP Product Specification  ## ۱. منطق خلق و دریافت ارزش  OXENN باید برای مشتری عدم‌قطعیت تصمیم درباره محصول/خدمت، حضور دیجیتال، مشتری، بازار و رقابت را کاهش دهد. ارزش قابل فروش زمانی ایجاد می‌شود که مشتری بتواند یک مسئله واقعی را به خروجی قابل استفاده و قابل پیگیری تبدیل کند؛ نه صرفاً دریافت یک امتیاز یا داشبورد.  واحد خ`
  },
  {
    slug: "business",
    titleEn: "مدل کسب‌وکار",
    titleFa: "مدل کسب‌وکار",
    category: "business",
    categoryFa: "business",
    snippet: `# مدل کسب‌وکار  این پوشه برای طراحی و اعتبارسنجی مدل خلق، ارائه و کسب ارزش اوژن است.  ## سند آماده‌شده - [مدل کسب‌وکار و فرضیه‌های قیمت‌گذاری](./01-business-model-and-pricing-hypotheses.fa.md)  خروجی‌های آتی: - Business Model Canvas و فرضیات اصلی. - مدل درآمدی و معماری بسته‌ها. - قیمت‌گذاری و آزمون آمادگی پرداخت. - مدل خودخدمت در برابر خدمت همراه/تحلیل انسانی. - نقش مرحله دوم آژانس‌ها به‌عنوان مشتری چندمشتری یا شریک توزیع. - Unit Economics و هزینه واقعی ارائه هر سرویس.  هیچ روش قیمت‌گذاری یا درآ`
  },
  {
    slug: "01-founder-information-requirements.fa",
    titleEn: "فهرست اطلاعات موردنیاز از بنیان‌گذار برای تکمیل بسته OXENN",
    titleFa: "فهرست اطلاعات موردنیاز از بنیان‌گذار برای تکمیل بسته OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# فهرست اطلاعات موردنیاز از بنیان‌گذار برای تکمیل بسته OXENN  **نسخه:** 1.0   **تاریخ:** ۳ دسامبر ۲۰۲۶   **هدف:** گردآوری حداقل اطلاعات واقعی لازم برای تکمیل مدل مالی، اسناد شرکت و Data Room   **وضعیت:** قالب درخواست اطلاعات؛ هیچ مقدار یا مدرکی در این سند فرض نشده است  ## ۱. اصول گردآوری  - فقط اطلاعاتی دریافت شود که برای تصمیم یا سند مشخص لازم است. - هر مقدار باید منبع، تاریخ، واحد و مالک تأیید داشته باشد. - اگر داده وجود ندارد، وضعیت آن UNKNOWN یا NOT PROVIDED بماند؛ صفر وارد نشود. - داده حساس`
  },
  {
    slug: "business",
    titleEn: "اتاق داده (Data Room)",
    titleFa: "اتاق داده (Data Room)",
    category: "business",
    categoryFa: "business",
    snippet: `# اتاق داده (Data Room)  این پوشه برای بررسی موشکافانه سرمایه‌گذاران و شتاب‌دهنده‌هاست.  ## اسناد آماده‌شده - [فهرست اتاق داده فارسی](../investor/11-investor-data-room-index.fa.md) - [Investor Data Room Index — English](../investor/11-investor-data-room-index.en.md) - [فهرست بسته سرمایه‌گذاری](../investor/00-investor-package-index.fa.md)  ## چک‌لیست آماده‌شده - [فهرست اطلاعات موردنیاز از بنیان‌گذار](./01-founder-information-requirements.fa.md)  ## اسناد موردنیاز - اطلاعات شرکت، ساختار حقوقی و قر`
  },
  {
    slug: "business",
    titleEn: "برنامه مالی و تأمین سرمایه",
    titleFa: "برنامه مالی و تأمین سرمایه",
    category: "business",
    categoryFa: "business",
    snippet: `# برنامه مالی و تأمین سرمایه  این پوشه مرجع چارچوب مالی Pre-Seed و مستندات مربوط به نیاز سرمایه است.  ## اسناد آماده‌شده - [مدل مالی و برنامه تأمین مالی فارسی](../investor/08-financial-model-and-funding-plan.fa.md) - [Financial Model & Funding Plan — English](../investor/08-financial-model-and-funding-plan.en.md) - [قالب خالی فرضیات مالی (CSV)](../investor/08-financial-model-input-template.csv)  ## خروجی‌های تکمیلی موردنیاز - مدل مالی سه‌ساله با فرمول‌ها و جریان نقدی ماهانه. - ساختار هزینه و هزی`
  },
  {
    slug: "01-first-market-experiment-plan.fa",
    titleEn: "برنامه آزمایش ورود اولیه به بازار OXENN",
    titleFa: "برنامه آزمایش ورود اولیه به بازار OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# برنامه آزمایش ورود اولیه به بازار OXENN  **نسخه:** 1.0   **تاریخ:** ۳ دسامبر ۲۰۲۶   **وضعیت:** برنامه پیشنهادی اجرایی؛ هیچ مصاحبه، فروش یا پایلوتی با این سند انجام‌شده تلقی نمی‌شود  ## ۱. هدف  هدف مرحله اول، انتخاب یک زیر‌بخش مشخص از کسب‌وکارهای دیجیتال ایران و شناسایی یک مسئله فوری و قابل خرید است. هدف این مرحله «اثبات کل بازار» یا تولید آمار نماینده کل ایران نیست.  ## ۲. دامنه و محدودیت  - جغرافیا: ایران. - گروه اصلی: کسب‌وکارهای دیجیتال. - آژانس‌ها: خارج از موج اول. - خوشه‌های قابل مقایسه: `
  },
  {
    slug: "02-customer-discovery-execution-kit.fa",
    titleEn: "بسته اجرایی کشف مشتری OXENN — نسخه اول",
    titleFa: "بسته اجرایی کشف مشتری OXENN — نسخه اول",
    category: "business",
    categoryFa: "business",
    snippet: `# بسته اجرایی کشف مشتری OXENN — نسخه اول  **تاریخ:** ۳ دسامبر ۲۰۲۶   **وضعیت:** آماده اجرا؛ هنوز هیچ دعوت، مصاحبه، تماس یا پایلوتی انجام نشده است   **دامنه:** کسب‌وکارهای دیجیتال ایران؛ آژانس‌ها خارج از موج اول  ## ۱. هدف دور اول  هدف این بسته، تبدیل برنامه تحقیق به عملیات قابل ثبت و قابل ممیزی است: - ساخت نمونه اولیه از کسب‌وکارهای عمومی و قابل بررسی؛ - دعوت از افراد دارای تجربه مستقیم در تصمیم محصول، رشد، تجارت الکترونیکی یا ارائه خدمت؛ - اجرای ۲۰ مصاحبه کیفی، با توزیع بازنگری‌شده ۷ SaaS/نرم‌افزار،`
  },
  {
    slug: "03-priority-interview-shortlist.fa",
    titleEn: "فهرست اولویت‌دار مصاحبه‌های کشف مشتری OXENN",
    titleFa: "فهرست اولویت‌دار مصاحبه‌های کشف مشتری OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# فهرست اولویت‌دار مصاحبه‌های کشف مشتری OXENN  **تاریخ ارزیابی:** ۳ دسامبر ۲۰۲۶   **شاخه:** \`docs/business-preseed-phase-0\`   **وضعیت:** shortlist پژوهشی اولیه؛ هیچ دعوت یا تماسی ارسال نشده است.  ## هدف و روش  هدف انتخاب پنج نمونه برای دور نخست مصاحبه کیفی است؛ نه تخمین اندازه بازار و نه اعلام مشتری/ICP قطعی. انتخاب بر پایه اطلاعات عمومی موجود در ردیاب و ارزیابی تناسب با مسیرهای فعلی OXENN انجام شده است.  امتیاز ۱ تا ۵ یک امتیاز تصمیم‌یار کیفی است و نباید به‌عنوان داده آماری یا احتمال خرید تفسیر`
  },
  {
    slug: "business",
    titleEn: "ورود به بازار و رشد",
    titleFa: "ورود به بازار و رشد",
    category: "business",
    categoryFa: "business",
    snippet: `# ورود به بازار و رشد  این پوشه مرجع برنامه اجرایی ورود به بازار و جذب مشتری OXENN است.  ## اسناد آماده‌شده - [برنامه اعتبارسنجی مشتری و Traction فارسی](../investor/10-customer-validation-and-traction-plan.fa.md) - [Customer Validation & Traction Plan — English](../investor/10-customer-validation-and-traction-plan.en.md) - [برنامه ارتباطات جذب سرمایه فارسی](../investor/12-fundraising-outreach-plan.fa.md) - [Fundraising Outreach Plan — English](../investor/12-fundraising-outreach-plan.en.md) - [ر`
  },
  {
    slug: "00-investor-package-index.en",
    titleEn: "OXENN — Investor Package Index (English)",
    titleFa: "OXENN — Investor Package Index (English)",
    category: "business",
    categoryFa: "business",
    snippet: `# OXENN — Investor Package Index (English)  **Working branch:** docs/business-preseed-phase-0   **Last reviewed:** 2 December 2026   **Overall status:** Core and supplemental documents have been created; the package is not yet approved for external circulation.  ## Core documents - Executive Summary: 00-oxenn-executive-summary - Company Profile: 01-oxenn-company-profile - Product Overview: 02-oxenn-product-overview - Textual Pitch Deck content: 03-oxenn-investor-pitch-deck - Product Demo Script:`
  },
  {
    slug: "00-investor-package-index.fa",
    titleEn: "فهرست بسته سرمایه‌گذاری OXENN",
    titleFa: "فهرست بسته سرمایه‌گذاری OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# فهرست بسته سرمایه‌گذاری OXENN  **شاخه کاری:** docs/business-preseed-phase-0   **آخرین بازبینی:** ۲ دسامبر ۲۰۲۶   **وضعیت کلی:** اسناد پایه و تکمیلی ایجاد شده‌اند؛ بسته هنوز برای ارسال بیرونی آماده نیست.  ## اسناد پایه - خلاصه اجرایی فارسی/انگلیسی: 00-oxenn-executive-summary - پروفایل شرکت فارسی/انگلیسی: 01-oxenn-company-profile - معرفی محصول فارسی/انگلیسی: 02-oxenn-product-overview - محتوای متنی Pitch Deck فارسی/انگلیسی: 03-oxenn-investor-pitch-deck - سناریوی دموی فارسی/انگلیسی: 04-oxenn-product-demo-script`
  },
  {
    slug: "00-oxenn-executive-summary.en",
    titleEn: "OXENN — Executive Summary",
    titleFa: "OXENN — Executive Summary",
    category: "business",
    categoryFa: "business",
    snippet: `# OXENN — Executive Summary  **Version:** 1.0   **Status:** Pre-Seed strategic draft; internal working document pending verified company information   **Language:** English; secondary version aligned with the Persian master   **Date:** 2026-12-01  ## Overview  OXENN is a Product & Market Improvement Intelligence Platform. It is being designed to help businesses assess an existing product or service in its market and digital context, identify evidence-backed gaps and opportunities, and turn findi`
  },
  {
    slug: "00-oxenn-executive-summary.fa",
    titleEn: "خلاصه اجرایی OXENN (اوژن)",
    titleFa: "خلاصه اجرایی OXENN (اوژن)",
    category: "business",
    categoryFa: "business",
    snippet: `# خلاصه اجرایی OXENN (اوژن)  **نسخه:** 1.0   **وضعیت:** پیش‌نویس راهبردی Pre-Seed؛ قابل استفاده داخلی و نیازمند تکمیل اطلاعات شرکتی   **زبان:** فارسی؛ نسخه مرجع   **تاریخ:** ۲۰۲۶-۱۲-۰۱  ## معرفی کوتاه  OXENN (اوژن) یک پلتفرم هوشمندی ارزیابی و بهبود محصول و بازار است. هدف آن کمک به کسب‌وکارها برای درک بهتر وضعیت محصول یا خدمت موجود، بررسی زمینه بازار و رقابت، شناسایی شکاف‌ها و فرصت‌های قابل پیگیری و تبدیل یافته‌ها به پیشنهادها و برنامه‌های بهبود قابل بازبینی است.  اوژن می‌خواهد فاصله میان «جمع‌آو`
  },
  {
    slug: "01-oxenn-company-profile.en",
    titleEn: "OXENN — Company Profile",
    titleFa: "OXENN — Company Profile",
    category: "business",
    categoryFa: "business",
    snippet: `# OXENN — Company Profile  **Version:** 1.0   **Status:** Company profile framework; legal identity and team information pending   **Language:** English; secondary version aligned with the Persian master   **Date:** 2026-12-01  ## 1. Company at a glance  **Trading / project name:** OXENN   **Legal entity name:** To be completed and updated later.   **Registration status and jurisdiction:** To be completed and updated later.   **Official website and contact channels:** To be completed and updated`
  },
  {
    slug: "01-oxenn-company-profile.fa",
    titleEn: "پروفایل شرکت OXENN (اوژن)",
    titleFa: "پروفایل شرکت OXENN (اوژن)",
    category: "business",
    categoryFa: "business",
    snippet: `# پروفایل شرکت OXENN (اوژن)  **نسخه:** 1.0   **وضعیت:** قالب شرکتی و معرفی راهبردی؛ اطلاعات هویتی و تیمی در انتظار تکمیل   **زبان:** فارسی؛ نسخه مرجع   **تاریخ:** ۲۰۲۶-۱۲-۰۱  ## ۱. معرفی شرکت  **نام تجاری:** OXENN (اوژن)   **نام حقوقی:** بعداً تکمیل و به‌روزرسانی خواهد شد.   **وضعیت ثبت و حوزه قضایی:** بعداً تکمیل و به‌روزرسانی خواهد شد.   **وب‌سایت و راه‌های ارتباطی رسمی:** بعداً تکمیل و به‌روزرسانی خواهد شد.   **سال آغاز فعالیت و محل فعالیت:** بعداً تکمیل و به‌روزرسانی خواهد شد.   **مرحله کسب‌`
  },
  {
    slug: "02-oxenn-product-overview.en",
    titleEn: "OXENN — Product Overview",
    titleFa: "OXENN — Product Overview",
    category: "business",
    categoryFa: "business",
    snippet: `# OXENN — Product Overview  **Version:** 1.0   **Status:** Product overview based on approved scope; implementation claims remain subject to technical evidence   **Language:** English; secondary version aligned with the Persian master   **Date:** 2026-12-01  ## 1. Product definition  OXENN is a Product & Market Improvement Intelligence Platform. It is intended to help businesses assess an existing product or service, understand its market and competitive context, identify supportable gaps and op`
  },
  {
    slug: "02-oxenn-product-overview.fa",
    titleEn: "معرفی محصول OXENN (اوژن)",
    titleFa: "معرفی محصول OXENN (اوژن)",
    category: "business",
    categoryFa: "business",
    snippet: `# معرفی محصول OXENN (اوژن)  **نسخه:** 1.0   **وضعیت:** معرفی محصول بر اساس دامنه مصوب؛ وضعیت اجرایی هر قابلیت تابع شواهد فنی است   **زبان:** فارسی؛ نسخه مرجع   **تاریخ:** ۲۰۲۶-۱۲-۰۱  ## ۱. تعریف محصول  OXENN پلتفرم هوشمندی ارزیابی و بهبود محصول و بازار است. این پلتفرم با هدف کمک به کسب‌وکارها برای ارزیابی محصول یا خدمت موجود، فهم زمینه بازار و رقابت، شناسایی شکاف‌ها و فرصت‌های قابل استناد و تدوین برنامه‌های بهبود قابل بازبینی طراحی شده است.  محصول باید به تصمیم‌گیرنده کمک کند میان این موارد تمای`
  },
  {
    slug: "03-oxenn-investor-pitch-deck.en",
    titleEn: "OXENN — Investor Pitch Deck",
    titleFa: "OXENN — Investor Pitch Deck",
    category: "business",
    categoryFa: "business",
    snippet: `# OXENN — Investor Pitch Deck  **Version:** 1.0   **Stage:** Pre-Seed   **Status:** Slide-by-slide narrative ready for visual production; team and financial data intentionally left pending   **Language:** English; secondary version aligned with the Persian master   **Date:** 2026-12-01  > This file defines the complete slide sequence and content. A designed PowerPoint file has not yet been produced. No market-size, traction, revenue, or fundraising figures have been invented.  ## Slide 1 — OXENN`
  },
  {
    slug: "03-oxenn-investor-pitch-deck.fa",
    titleEn: "ارائه سرمایه‌گذاری OXENN — Pitch Deck",
    titleFa: "ارائه سرمایه‌گذاری OXENN — Pitch Deck",
    category: "business",
    categoryFa: "business",
    snippet: `# ارائه سرمایه‌گذاری OXENN — Pitch Deck  **نسخه:** 1.0   **مرحله:** Pre-Seed   **وضعیت:** محتوای اسلایدی آماده انتقال به قالب ارائه؛ داده‌های تیمی و مالی عمداً خالی مانده‌اند   **زبان:** فارسی؛ نسخه مرجع   **تاریخ:** ۲۰۲۶-۱۲-۰۱  > این فایل محتوای کامل و ترتیب اسلایدها را تعریف می‌کند؛ فایل طراحی‌شده PowerPoint هنوز تولید نشده است. هیچ عدد بازار، traction، درآمد یا درخواست سرمایه بدون مدرک در اسلایدها ساخته نشده است.  ## اسلاید ۱ — OXENN **هوشمندی ارزیابی و بهبود محصول و بازار**  از شناخت وضعیت م`
  },
  {
    slug: "04-oxenn-product-demo-script.en",
    titleEn: "OXENN — Product Demo Script",
    titleFa: "OXENN — Product Demo Script",
    category: "business",
    categoryFa: "business",
    snippet: `# OXENN — Product Demo Script  **Version:** 1.0   **Suggested duration:** 8–12 minutes   **Audience:** Investors, accelerators, or prospective customers   **Status:** Presentation script; actual routes and demo data must be verified before use   **Language:** English; secondary version aligned with the Persian master   **Date:** 2026-12-01  ## 1. Demo objective  The demo should communicate the intended OXENN experience: define a product or service, select an assessment type, inspect findings wit`
  },
  {
    slug: "04-oxenn-product-demo-script.fa",
    titleEn: "سناریوی دموی محصول OXENN (اوژن)",
    titleFa: "سناریوی دموی محصول OXENN (اوژن)",
    category: "business",
    categoryFa: "business",
    snippet: `# سناریوی دموی محصول OXENN (اوژن)  **نسخه:** 1.0   **مدت پیشنهادی:** ۸ تا ۱۲ دقیقه   **مخاطب:** سرمایه‌گذار، شتاب‌دهنده یا مشتری بالقوه   **وضعیت:** سناریوی ارائه؛ مسیرهای واقعی و داده‌های دمو باید پیش از اجرا تأیید شوند   **زبان:** فارسی؛ نسخه مرجع   **تاریخ:** ۲۰۲۶-۱۲-۰۱  ## ۱. هدف دمو  هدف دمو نشان‌دادن منطق تجربه مورد نظر OXENN است: تعریف یک محصول یا خدمت، انتخاب نوع ارزیابی، مشاهده یافته‌ها با منشأ و محدودیت، و تبدیل آن‌ها به پیشنهادهای قابل بازبینی.  دمو نباید به‌تنهایی اثبات‌کننده دقت باز`
  },
  {
    slug: "05-oxenn-vision-and-mission.en",
    titleEn: "OXENN — Vision, Mission & Guiding Principles",
    titleFa: "OXENN — Vision, Mission & Guiding Principles",
    category: "business",
    categoryFa: "business",
    snippet: `# OXENN — Vision, Mission & Guiding Principles  **Version:** 1.0   **Status:** Proposed strategic statement; subject to founder approval   **Language:** English; secondary version aligned with the Persian master   **Date:** 2026-12-01  ## 1. Vision  **A world where businesses can make better-informed decisions about the products and services they offer, and improve them deliberately and continuously.**  OXENN's vision is about improving the quality of product and market decisions—not simply incr`
  },
  {
    slug: "05-oxenn-vision-and-mission.fa",
    titleEn: "چشم‌انداز، مأموریت و اصول راهنمای OXENN",
    titleFa: "چشم‌انداز، مأموریت و اصول راهنمای OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# چشم‌انداز، مأموریت و اصول راهنمای OXENN  **نسخه:** 1.0   **وضعیت:** بیانیه راهبردی پیشنهادی؛ قابل بازنگری با تصمیم مالک   **زبان:** فارسی؛ نسخه مرجع   **تاریخ:** ۲۰۲۶-۱۲-۰۱  ## ۱. چشم‌انداز (Vision)  **جهانی که در آن کسب‌وکارها بتوانند درباره محصول و خدمتی که عرضه می‌کنند، با شواهد روشن‌تر تصمیم بگیرند و بهبود آن را آگاهانه و پیوسته پیش ببرند.**  چشم‌انداز OXENN بر بهتر شدن کیفیت تصمیم‌های محصول و بازار متمرکز است؛ نه صرفاً افزایش تعداد ابزارها یا تولید گزارش‌های بیشتر.  ## ۲. مأموریت (Mission`
  },
  {
    slug: "06-oxenn-pitch-deck-generation-prompt.fa",
    titleEn: "پرامپت جامع تولید ارائه سرمایه‌گذاری OXENN (Investor Pitch Deck)",
    titleFa: "پرامپت جامع تولید ارائه سرمایه‌گذاری OXENN (Investor Pitch Deck)",
    category: "business",
    categoryFa: "business",
    snippet: `# پرامپت جامع تولید ارائه سرمایه‌گذاری OXENN (Investor Pitch Deck)  **نسخه پرامپت:** 1.0   **زبان اصلی ارائه:** فارسی   **زبان ثانویه:** انگلیسی   **مرحله جذب سرمایه:** Pre-Seed   **مخزن مرجع:** \`DiabloNova/oxenn\`   **شاخه اسناد:** \`main\` (یا آخرین نسخه شاخه پیش‌فرض مخزن)  ---  ## ۱. نقش و مأموریت  تو یک تیم حرفه‌ای متشکل از متخصصان طراحی ارائه سرمایه‌گذاری، استراتژی محصول B2B، روایت‌پردازی تجاری، طراحی هویت بصری و ارائه‌های سطح مدیران هستی.  مأموریت تو طراحی یک Investor Pitch Deck حرفه‌ای، دقیق`
  },
  {
    slug: "07-one-page-teaser.en",
    titleEn: "OXENN — One-Page Teaser",
    titleFa: "OXENN — One-Page Teaser",
    category: "business",
    categoryFa: "business",
    snippet: `# OXENN — One-Page Teaser  **Version:** 1.0 | **Status:** Internal draft; company details and owner approval required before external circulation   **Stage:** Pre-Seed | **Initial market:** Iran | **First-wave customers:** Digital businesses  ## What is OXENN? OXENN is a Product & Market Improvement Intelligence Platform under development. It is intended to help businesses assess an existing product or service in its digital, value, market, and competitive context; identify evidence-backed gaps `
  },
  {
    slug: "07-one-page-teaser.fa",
    titleEn: "معرفی یک‌صفحه‌ای OXENN",
    titleFa: "معرفی یک‌صفحه‌ای OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# معرفی یک‌صفحه‌ای OXENN  **نسخه:** 1.0 | **وضعیت:** پیش‌نویس داخلی؛ پیش از ارسال بیرونی نیازمند تکمیل اطلاعات شرکت و تأیید مالک   **مرحله:** Pre-Seed | **بازار ورود:** ایران | **مشتری موج اول:** کسب‌وکارهای دیجیتال  ## OXENN چیست؟ OXENN یک پلتفرم هوشمندی ارزیابی و بهبود محصول و بازار است که در حال توسعه است تا به کسب‌وکارها کمک کند محصول یا خدمت موجود خود را در زمینه حضور دیجیتال، ارزش پیشنهادی، بازار و رقابت ارزیابی کنند؛ شکاف‌ها و فرصت‌های متکی بر شواهد را بشناسند؛ و پیشنهادهای بهبود را به‌شک`
  },
  {
    slug: "08-financial-model-and-funding-plan.en",
    titleEn: "OXENN — Financial Model & Funding Plan",
    titleFa: "OXENN — Financial Model & Funding Plan",
    category: "business",
    categoryFa: "business",
    snippet: `# OXENN — Financial Model & Funding Plan  **Version:** 1.0 | **Status:** Model framework; no numerical forecast may be published without verified inputs   **Horizon:** 36 monthly periods, with quarterly and annual summaries  ## 1. Governing rule Reliable inputs for pricing, conversion, payroll, CAC, revenue, raise size, or runway are not currently available. Numeric cells must remain blank until supplied and approved by the owner. Illustrative figures must never be represented as OXENN forecasts`
  },
  {
    slug: "08-financial-model-and-funding-plan.fa",
    titleEn: "مدل مالی و برنامه تأمین مالی OXENN",
    titleFa: "مدل مالی و برنامه تأمین مالی OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# مدل مالی و برنامه تأمین مالی OXENN  **نسخه:** 1.0 | **وضعیت:** چارچوب مدل؛ پیش‌بینی عددی بدون ورودی تأییدشده منتشر نمی‌شود   **افق مدل:** ۳۶ ماه، ماهانه؛ جمع‌بندی فصلی و سالانه  ## ۱. اصل حاکم اطلاعات قابل اتکایی برای تعیین قیمت، نرخ تبدیل، هزینه نیروی انسانی، CAC، درآمد، مبلغ جذب یا runway در دسترس نیست. بنابراین خانه‌های عددی باید تا دریافت داده و تأیید مالک خالی بمانند. هیچ عدد نمونه‌ای نباید به‌عنوان پیش‌بینی OXENN تعبیر شود.  ## ۲. ساختار مدل مالی 1. Control & Assumptions: تاریخ مبنا، ارز`
  },
  {
    slug: "09-iran-market-and-competitive-analysis.en",
    titleEn: "OXENN — Iran Market Research & Competitive Analysis",
    titleFa: "OXENN — Iran Market Research & Competitive Analysis",
    category: "business",
    categoryFa: "business",
    snippet: `# OXENN — Iran Market Research & Competitive Analysis  **Version:** 1.0 | **As of:** 2 December 2026   **Status:** Initial desk research; TAM/SAM/SOM and OXENN-specific demand are not yet calculated or proven.  ## 1. Research question Do digital businesses in Iran have an urgent, budgeted problem around assessing digital presence, value proposition, competitive position, and improvement priorities that OXENN can solve at acceptable quality and delivery cost? Macro internet and e-commerce statist`
  },
  {
    slug: "09-iran-market-and-competitive-analysis.fa",
    titleEn: "تحقیق بازار ایران و تحلیل رقابتی OXENN",
    titleFa: "تحقیق بازار ایران و تحلیل رقابتی OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# تحقیق بازار ایران و تحلیل رقابتی OXENN  **نسخه:** 1.0 | **تاریخ مبنا:** ۲ دسامبر ۲۰۲۶   **وضعیت:** تحقیق میزکار اولیه؛ TAM/SAM/SOM و تقاضای مشخص برای OXENN هنوز محاسبه یا اثبات نشده‌اند.  ## ۱. پرسش تحقیق آیا در میان کسب‌وکارهای دیجیتال ایران مسئله‌ای فوری و دارای بودجه پیرامون ارزیابی حضور دیجیتال، ارزش پیشنهادی، موقعیت رقابتی و اولویت‌های بهبود وجود دارد که OXENN بتواند با کیفیت و هزینه قابل قبول حل کند؟ آمار کلان اینترنت یا تجارت الکترونیکی به‌تنهایی پاسخ این پرسش نیست.  ## ۲. شواهد کلان زم`
  },
  {
    slug: "10-customer-validation-and-traction-plan.en",
    titleEn: "OXENN — Customer Validation & Traction Plan",
    titleFa: "OXENN — Customer Validation & Traction Plan",
    category: "business",
    categoryFa: "business",
    snippet: `# OXENN — Customer Validation & Traction Plan  **Version:** 1.0 | **Status:** Execution plan; no interviews, pilots, or traction are claimed.  ## 1. Objective Reduce four Pre-Seed uncertainties: whether a real and urgent problem exists; which digital-business segment experiences it most acutely; whether OXENN outputs are trusted and useful; and whether a buyer will make a real commitment or payment.  ## 2. Stages and evidence gates | Stage | Activity | Auditable output | Proposed exit gate | |--`
  },
  {
    slug: "10-customer-validation-and-traction-plan.fa",
    titleEn: "برنامه اعتبارسنجی مشتری و ایجاد شواهد Traction برای OXENN",
    titleFa: "برنامه اعتبارسنجی مشتری و ایجاد شواهد Traction برای OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# برنامه اعتبارسنجی مشتری و ایجاد شواهد Traction برای OXENN  **نسخه:** 1.0 | **وضعیت:** برنامه اجرایی؛ هیچ مصاحبه، پایلوت یا traction در این سند ادعا نمی‌شود.  ## ۱. هدف کاهش چهار عدم‌قطعیت Pre-Seed: وجود مسئله واقعی و فوری؛ انتخاب زیر‌بخش مناسب؛ اعتمادپذیری و فایده خروجی؛ و تمایل به تعهد یا پرداخت واقعی.  ## ۲. مراحل و معیار عبور | مرحله | فعالیت | خروجی قابل ممیزی | معیار عبور پیشنهادی | |---|---|---|---| | آماده‌سازی | فرضیه، نمونه‌گیری، رضایت و فرم‌ها | research brief و فهرست نمونه | هر مصاح`
  },
  {
    slug: "11-investor-data-room-index.en",
    titleEn: "OXENN — Investor Data Room Index",
    titleFa: "OXENN — Investor Data Room Index",
    category: "business",
    categoryFa: "business",
    snippet: `# OXENN — Investor Data Room Index  **Version:** 1.0 | **Status:** Proposed structure; not ready for external sharing.  ## 1. Folder structure | Folder | Contents | Current status | |---|---|---| | 00-Read-Me | Index, usage guide, snapshot date, authorized audience | This is the initial index | | 01-Company | Company profile, registration, ownership, licenses | Legal identity pending | | 02-Founders-Team | Verified bios, roles, time commitment | Awaiting owner information | | 03-Product | Produc`
  },
  {
    slug: "11-investor-data-room-index.fa",
    titleEn: "فهرست اتاق داده سرمایه‌گذاران OXENN",
    titleFa: "فهرست اتاق داده سرمایه‌گذاران OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# فهرست اتاق داده سرمایه‌گذاران OXENN  **نسخه:** 1.0 | **وضعیت:** ساختار پیشنهادی؛ اتاق داده هنوز آماده اشتراک بیرونی نیست.  ## ۱. ساختار پوشه‌ها | پوشه | محتوا | وضعیت فعلی | |---|---|---| | 00-Read-Me | فهرست، راهنمای استفاده، تاریخ snapshot و مخاطب مجاز | این سند پایه اولیه است | | 01-Company | معرفی شرکت، ثبت، مالکیت و مجوزها | اطلاعات هویتی/حقوقی در انتظار تکمیل | | 02-Founders-Team | رزومه تأییدشده، نقش‌ها و تعهد زمانی | در انتظار اطلاعات مالک | | 03-Product | معرفی محصول، دامنه، roadmap، `
  },
  {
    slug: "12-fundraising-outreach-plan.en",
    titleEn: "OXENN — Fundraising Outreach Plan",
    titleFa: "OXENN — Fundraising Outreach Plan",
    category: "business",
    categoryFa: "business",
    snippet: `# OXENN — Fundraising Outreach Plan  **Version:** 1.0 | **Status:** Preparation plan; target list and external outreach are not approved   **Stage:** Pre-Seed | **Operating market:** Iran  ## 1. Objective Identify investors/accelerators aligned with OXENN's stage, market, product model, and risks. The goal is qualified, traceable conversations—not mass emailing.  ## 2. Readiness gate Before formal outreach, confirm an approved teaser; actual product status and limitations tied to date/commit; cu`
  },
  {
    slug: "12-fundraising-outreach-plan.fa",
    titleEn: "برنامه شناسایی سرمایه‌گذار و ارتباطات جذب سرمایه OXENN",
    titleFa: "برنامه شناسایی سرمایه‌گذار و ارتباطات جذب سرمایه OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# برنامه شناسایی سرمایه‌گذار و ارتباطات جذب سرمایه OXENN  **نسخه:** 1.0 | **وضعیت:** برنامه آماده‌سازی؛ فهرست هدف و تماس بیرونی هنوز تأیید نشده است   **مرحله:** Pre-Seed | **بازار عملیاتی:** ایران  ## ۱. هدف یافتن سرمایه‌گذار یا شتاب‌دهنده متناسب با مرحله، بازار، مدل محصول و ریسک‌های OXENN؛ ایجاد گفت‌وگوی واجد شرایط و قابل پیگیری، نه ارسال انبوه پیام.  ## ۲. دروازه آمادگی پیش از تماس پیش از outreach رسمی باید این موارد روشن باشند: Teaser تأییدشده؛ وضعیت واقعی محصول و محدودیت‌ها با تاریخ و commit`
  },
  {
    slug: "13-investor-target-shortlist.en",
    titleEn: "OXENN — Preliminary Investor & Accelerator Target List",
    titleFa: "OXENN — Preliminary Investor & Accelerator Target List",
    category: "business",
    categoryFa: "business",
    snippet: `# OXENN — Preliminary Investor & Accelerator Target List  **Version:** 1.0 | **Source review date:** 2 December 2026   **Status:** Initial research shortlist; none is finally approved, contacted, or committed to invest.  ## 1. Selection criteria Pre-Seed fit; focus on software, digital businesses, MarTech, e-commerce, AI, or data; ability to operate/invest in Iran; a public application route; evidence of current activity; and legal/operational feasibility. Sector fit does not imply acceptance or`
  },
  {
    slug: "13-investor-target-shortlist.fa",
    titleEn: "فهرست اولیه سرمایه‌گذاران و شتاب‌دهنده‌های بالقوه OXENN",
    titleFa: "فهرست اولیه سرمایه‌گذاران و شتاب‌دهنده‌های بالقوه OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# فهرست اولیه سرمایه‌گذاران و شتاب‌دهنده‌های بالقوه OXENN  **نسخه:** 1.0 | **تاریخ بررسی منابع:** ۲ دسامبر ۲۰۲۶   **وضعیت:** فهرست اولیه تحقیق؛ هیچ‌یک تأیید نهایی، تماس‌گرفته‌شده یا متعهد به سرمایه‌گذاری نیستند.  ## ۱. معیار انتخاب تناسب با Pre-Seed؛ تمرکز بر نرم‌افزار، کسب‌وکار دیجیتال، MarTech، تجارت الکترونیکی، AI و داده؛ امکان سرمایه‌گذاری/فعالیت در ایران؛ وجود مسیر رسمی ارسال درخواست؛ شواهد از فعالیت جاری؛ و امکان حقوقی و عملی سرمایه‌گذاری. تناسب صنعتی به‌تنهایی به معنی پذیرش یا سرمایه‌گذار`
  },
  {
    slug: "business",
    titleEn: "بسته معرفی سرمایه‌گذار OXENN",
    titleFa: "بسته معرفی سرمایه‌گذار OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# بسته معرفی سرمایه‌گذار OXENN  **مرحله:** Pre-Seed   **وضعیت:** اسناد پایه فاز اول و اسناد تکمیلی آمادگی جذب سرمایه تهیه شده‌اند؛ بسته هنوز برای ارسال بیرونی آماده نیست.   **زبان مرجع:** فارسی؛ نسخه انگلیسی باید از نظر معنا و سطح قطعیت با آن هم‌تراز بماند.  ## فهرست تحویل فاز اول | خروجی | فارسی | English | |---|---|---| | خلاصه اجرایی | [Executive Summary — FA](./00-oxenn-executive-summary.fa.md) | [Executive Summary — EN](./00-oxenn-executive-summary.en.md) | | پروفایل شرکت | [Company Profile`
  },
  {
    slug: "01-competitive-intelligence-matrix.fa",
    titleEn: "ماتریس هوشمندی رقابتی OXENN — بازار ایران",
    titleFa: "ماتریس هوشمندی رقابتی OXENN — بازار ایران",
    category: "business",
    categoryFa: "business",
    snippet: `# ماتریس هوشمندی رقابتی OXENN — بازار ایران  **نسخه:** 1.0   **تاریخ بررسی:** ۳ دسامبر ۲۰۲۶   **وضعیت:** تحقیق میزکار؛ ارزیابی محصولی اولیه، نه آزمون عملی همه رقبا   **دامنه:** ابزارهای SEO/visibility، تحلیل داده، خدمات مشاوره و جایگزین‌های دستی  ## ۱. هدف و مرز تحلیل  هدف، شناسایی جایگزین‌هایی است که مشتری بالقوه OXENN برای حل مسئله کشف‌پذیری دیجیتال، شناخت رقبا، ارزیابی ارزش محصول و اولویت‌بندی بهبود به کار می‌گیرد. «رقیب» فقط شرکت نرم‌افزاری مشابه نیست؛ ابزارهای تخصصی، مشاوران، آژانس‌ها، گزار`
  },
  {
    slug: "business",
    titleEn: "تحقیقات بازار",
    titleFa: "تحقیقات بازار",
    category: "business",
    categoryFa: "business",
    snippet: `# تحقیقات بازار  این پوشه مرجع تحقیقات بازار ایران و در مراحل بعد، بازارهای بین‌المللی است.  ## اسناد آماده‌شده - [تحقیق بازار ایران و تحلیل رقابتی فارسی](../investor/09-iran-market-and-competitive-analysis.fa.md) - [Iran Market Research & Competitive Analysis — English](../investor/09-iran-market-and-competitive-analysis.en.md) - [برنامه ICP و کشف مشتری](../strategy/03-initial-icp-and-customer-discovery.fa.md) - [راهبرد ورود به بازار ایران](../strategy/04-iran-market-entry.fa.md)  ## اسناد تحقی`
  },
  {
    slug: "00-decisions-and-assumptions.fa",
    titleEn: "دفتر تصمیم‌ها، فرضیه‌ها و موارد باز راهبرد OXENN",
    titleFa: "دفتر تصمیم‌ها، فرضیه‌ها و موارد باز راهبرد OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# دفتر تصمیم‌ها، فرضیه‌ها و موارد باز راهبرد OXENN  **نسخه:** 2.0   **تاریخ بازبینی:** ۲۰۲۶-۱۲-۰۱   **وضعیت:** مرجع راهبردی فاز صفر؛ تصمیم‌های مالک از فرضیه‌های نیازمند آزمون تفکیک شده‌اند   **زبان مرجع:** فارسی  ## ۱. هدف و نحوه استفاده  این سند نقطه شروع تصمیم‌گیری برای راهبرد تجاری OXENN است. هدف آن حفظ مرز روشن میان چهار نوع گزاره است:  1. **تصمیم مالک:** انتخابی که مالک پروژه صریحاً تعیین کرده و اسناد دیگر باید با آن سازگار باشند. 2. **تعریف مصوب محصول:** دامنه و قواعدی که در مشخصات رسمی مح`
  },
  {
    slug: "01-positioning-and-narrative.fa",
    titleEn: "جایگاه‌یابی، ارزش پیشنهادی و روایت تجاری OXENN",
    titleFa: "جایگاه‌یابی، ارزش پیشنهادی و روایت تجاری OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# جایگاه‌یابی، ارزش پیشنهادی و روایت تجاری OXENN  **نسخه:** 2.0   **تاریخ بازبینی:** ۲۰۲۶-۱۲-۰۱   **وضعیت:** جایگاه‌یابی پیشنهادی؛ نیازمند آزمون مسئله، پیام و رفتار خرید   **زبان مرجع:** فارسی  ## ۱. هدف و مرز اعتبار  این سند چارچوب روایت تجاری OXENN را برای کشف مشتری، وب‌سایت، معرفی فروش و اسناد Pre-Seed تعیین می‌کند. جایگاه‌یابی در این مرحله یک پیشنهاد راهبردی است، نه مزیت رقابتی اثبات‌شده یا ادعای تقاضای قطعی.  مرجع تعریف محصول، [مشخصات رسمی MVP](../../product/OXENN_MVP_PRODUCT_SPECIFICATION.md)`
  },
  {
    slug: "02-product-scope-and-readiness.fa",
    titleEn: "دامنه محصول، مرز قابلیت‌ها و آمادگی عرضه OXENN",
    titleFa: "دامنه محصول، مرز قابلیت‌ها و آمادگی عرضه OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# دامنه محصول، مرز قابلیت‌ها و آمادگی عرضه OXENN  **نسخه:** 2.0   **تاریخ بازبینی:** ۲۰۲۶-۱۲-۰۱   **وضعیت:** دامنه محصول مرجع است؛ آمادگی runtime و انتشار عمومی تأیید نشده   **مبنای فنی بازبینی‌شده:** main@58370ac8792a9b7e5d5ad2de9b3660c66334c757  ## ۱. هدف و سلسله‌مراتب مرجع  این سند دامنه محصول مصوب را از وضعیت پیاده‌سازی، وضعیت سرویس و آمادگی عرضه جدا می‌کند تا در تصمیم‌های تجاری و سرمایه‌گذاری از بزرگ‌نمایی قابلیت‌ها جلوگیری شود.  ترتیب مرجع: 1. [مشخصات رسمی MVP](../../product/OXENN_MVP_PRODUCT_SPECIFICATION.md):`
  },
  {
    slug: "03-initial-icp-and-customer-discovery.fa",
    titleEn: "مشتری هدف اولیه (ICP) و برنامه کشف مشتری OXENN",
    titleFa: "مشتری هدف اولیه (ICP) و برنامه کشف مشتری OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# مشتری هدف اولیه (ICP) و برنامه کشف مشتری OXENN  **نسخه:** 2.0   **تاریخ بازبینی:** ۲۰۲۶-۱۲-۰۱   **وضعیت:** چارچوب کشف مشتری؛ ICP نهایی و تقاضای پرداخت هنوز اثبات نشده   **بازار:** ایران | **موج اول:** کسب‌وکارهای دیجیتال  ## ۱. هدف و قواعد تحقیق  هدف این سند انتخاب آگاهانه نخستین زیر‌بخش مشتری، مسئله ورودی و سناریوی پایلوت OXENN است. «کسب‌وکارهای دیجیتال» تصمیم قطعی مالک در سطح گروه اصلی است؛ اما شرکت SaaS، فروشگاه آنلاین یا ارائه‌دهنده خدمات دیجیتال هنوز به‌عنوان ICP برنده انتخاب نشده است.  ت`
  },
  {
    slug: "04-iran-market-entry.fa",
    titleEn: "راهبرد ورود اولیه OXENN به بازار ایران",
    titleFa: "راهبرد ورود اولیه OXENN به بازار ایران",
    category: "business",
    categoryFa: "business",
    snippet: `# راهبرد ورود اولیه OXENN به بازار ایران  **نسخه:** 2.0   **تاریخ بازبینی:** ۲۰۲۶-۱۲-۰۱   **وضعیت:** راهبرد ورود پیشنهادی بر پایه تصمیم مالک و شواهد کلان در دسترس؛ نیازمند کشف مشتری و بررسی عملیاتی/حقوقی   **بازار نخست:** ایران | **مشتری موج اول:** کسب‌وکارهای دیجیتال  ## ۱. خلاصه راهبرد  ورود OXENN به بازار ایران باید با فروش و یادگیری مستقیم از کسب‌وکارهای دیجیتال آغاز شود. در فاز نخست هدف، «پوشش کل بازار» یا فروش مجموعه‌ای از همه قابلیت‌ها نیست؛ هدف انتخاب یک مسئله واقعی، یک خوشه مشتری قابل د`
  },
  {
    slug: "05-claims-and-evidence-register.fa",
    titleEn: "دفتر ثبت ادعا، شواهد و مجوز انتشار OXENN",
    titleFa: "دفتر ثبت ادعا، شواهد و مجوز انتشار OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# دفتر ثبت ادعا، شواهد و مجوز انتشار OXENN  **نسخه:** 2.0   **تاریخ بازبینی:** ۲۰۲۶-۱۲-۰۱   **وضعیت:** مرجع کنترل ادعاهای محصول، فنی، بازار و سرمایه‌گذاری   **مخاطبان:** محصول، مهندسی، راهبرد، فروش، بازاریابی و تیم جذب سرمایه  ## ۱. هدف و دامنه  این دفتر مشخص می‌کند چه چیزی را می‌توان درباره OXENN گفت، در چه سطحی از قطعیت، با استناد به کدام مدرک، و تا چه زمانی. هدف آن جلوگیری از تبدیل این موارد به ادعای قطعی است: - دامنه‌ای که فقط در Product Specification تعریف شده است. - کد، صفحه یا endpoint که`
  },
  {
    slug: "06-current-engineering-readiness-review.fa",
    titleEn: "بازبینی آمادگی فنی و محصولی OXENN",
    titleFa: "بازبینی آمادگی فنی و محصولی OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# بازبینی آمادگی فنی و محصولی OXENN  **نسخه:** 1.0   **تاریخ بازبینی:** ۲۰۲۶-۱۲-۰۱   **وضعیت:** بازبینی ایستای مخزن انجام شد؛ آمادگی runtime و انتشار تأیید نشده است   **مخزن:** DiabloNova/oxenn   **شاخه مرجع بررسی:** main   **Commit بررسی‌شده:** 58370ac8792a9b7e5d5ad2de9b3660c66334c757   **شاخه مستندات:** docs/business-preseed-phase-0  ## ۱. خلاصه مدیریتی  این بازبینی برای به‌روزرسانی شواهد Engineering Baseline و جلوگیری از ادعاهای نادرست در مستندات سرمایه‌گذاری انجام شد. بررسی مستقیم ساختار و ف`
  },
  {
    slug: "business",
    titleEn: "راهبرد کسب‌وکار OXENN",
    titleFa: "راهبرد کسب‌وکار OXENN",
    category: "business",
    categoryFa: "business",
    snippet: `# راهبرد کسب‌وکار OXENN  این پوشه مرجع شش سند اصلی راهبردی فاز صفر است. شش سند با ترتیب زیر، یک زنجیره تصمیم‌گیری واحد می‌سازند: از تصمیم‌های مالک و مرز فرضیه‌ها، تا جایگاه‌یابی، دامنه و آمادگی، کشف مشتری، ورود به بازار و کنترل ادعاها.  ## شش سند اصلی  1. [00 — تصمیم‌ها و فرضیه‌ها](./00-decisions-and-assumptions.fa.md)      مرجع تصمیم‌های قطعی مالک، تعریف مصوب محصول، فرضیه‌ها، فرض‌های عملیاتی و موضوعات باز.  2. [01 — جایگاه‌یابی و روایت](./01-positioning-and-narrative.fa.md)      تعریف جایگاه پی`
  },
  {
    slug: "canonical-data-contract",
    titleEn: "Canonical Data Contract",
    titleFa: "Canonical Data Contract",
    category: "database",
    categoryFa: "Database",
    snippet: `# Canonical Data Contract  ## Architecture & Governance  The Oxenn database is defined strictly through **Drizzle ORM**. There is exactly one canonical representation of the application schema: the Drizzle declarations located in \`database/schema/index.ts\`. Physical database behavior is realized by the migration history, including SQL-only operations such as enabling and forcing row-level security (RLS). Schema changes should originate in the declarations; migration files remain the record of ho`
  },
  {
    slug: "reference-matrix",
    titleEn: "Database Reference Matrix",
    titleFa: "Database Reference Matrix",
    category: "database",
    categoryFa: "Database",
    snippet: `# Database Reference Matrix ## Table: \`admin_users\` - **Ownership Scope:** WORKSPACE_GLOBAL - **RLS Policies Declared:** None - **Tenant RLS Policy Coverage:** Not applicable (WORKSPACE_GLOBAL) - **Migration Coverage:** Not applicable (WORKSPACE_GLOBAL) - **Runtime Enforcement Verification:** Not applicable (WORKSPACE_GLOBAL) - **Status:** \`WIRED\` ## Table: \`aeo_analyses\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`ai_engines\` - **Ownership Scope:** GLOBAL_SHARED - **RLS Policies Declared:** None - **Tenant RLS Policy Coverage:** Not applicable (GLOBAL_SHARED) - **Migration Coverage:** Not applicable (GLOBAL_SHARED) - **Runtime Enforcement Verification:** Not applicable (GLOBAL_SHARED) - **Status:** \`ORPHAN-TABLE\` (LEGACY-CANDIDATE) ## Table: \`ai_observations\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`ORPHAN-TABLE\` (LEGACY-CANDIDATE) ## Table: \`ai_provider_configs\` - **Ownership Scope:** PLATFORM_OWNED - **RLS Policies Declared:** None - **Tenant RLS Policy Coverage:** Not applicable (PLATFORM_OWNED) - **Migration Coverage:** Not applicable (PLATFORM_OWNED) - **Runtime Enforcement Verification:** Not applicable (PLATFORM_OWNED) - **Status:** \`WIRED\` ## Table: \`ai_visibility_audits\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`api_keys\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`audit_prompts\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`audit_records\` - **Ownership Scope:** WORKSPACE_GLOBAL - **RLS Policies Declared:** None - **Tenant RLS Policy Coverage:** Not applicable (WORKSPACE_GLOBAL) - **Migration Coverage:** Not applicable (WORKSPACE_GLOBAL) - **Runtime Enforcement Verification:** Not applicable (WORKSPACE_GLOBAL) - **Status:** \`WIRED\` ## Table: \`auth_rate_limits\` - **Ownership Scope:** PLATFORM_OWNED - **RLS Policies Declared:** None - **Tenant RLS Policy Coverage:** Not applicable (PLATFORM_OWNED) - **Migration Coverage:** Not applicable (PLATFORM_OWNED) - **Runtime Enforcement Verification:** Not applicable (PLATFORM_OWNED) - **Status:** \`WIRED\` ## Table: \`brand_associations\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`brand_entity_associations\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`brand_mentions\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`ORPHAN-TABLE\` (LEGACY-CANDIDATE) ## Table: \`brands\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`citation_occurrences\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`citation_sources\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`citations\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`ORPHAN-TABLE\` (LEGACY-CANDIDATE) ## Table: \`competitive_analyses\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`ORPHAN-TABLE\` (LEGACY-CANDIDATE) ## Table: \`competitive_seo_findings\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`competitor_changes\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`competitors\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`crawl_cache\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`crawl_jobs\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`crawl_results\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`crawl_snapshots\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`credit_transactions\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`diagnostic_finding_relationships\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`diagnostic_findings\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`document_embeddings\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`email_verification_tokens\` - **Ownership Scope:** USER_OWNED - **RLS Policies Declared:** None - **Tenant RLS Policy Coverage:** Not applicable (USER_OWNED) - **Migration Coverage:** Not applicable (USER_OWNED) - **Runtime Enforcement Verification:** Not applicable (USER_OWNED) - **Status:** \`WIRED\` ## Table: \`entities\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`entity_relationships\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`faq_opportunities\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`feature_flags\` - **Ownership Scope:** PLATFORM_OWNED - **RLS Policies Declared:** None - **Tenant RLS Policy Coverage:** Not applicable (PLATFORM_OWNED) - **Migration Coverage:** Not applicable (PLATFORM_OWNED) - **Runtime Enforcement Verification:** Not applicable (PLATFORM_OWNED) - **Status:** \`WIRED\` ## Table: \`historical_metrics\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`keywords\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`keywords_topics\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`kg_alignments\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`kg_entities\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`kg_relationships\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`monitoring_alerts\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`monitoring_configs\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`organization_invitations\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`organization_members\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`organizations\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`pages\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`pages_entities\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`pages_keywords\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`pages_topics\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`password_reset_tokens\` - **Ownership Scope:** USER_OWNED - **RLS Policies Declared:** None - **Tenant RLS Policy Coverage:** Not applicable (USER_OWNED) - **Migration Coverage:** Not applicable (USER_OWNED) - **Runtime Enforcement Verification:** Not applicable (USER_OWNED) - **Status:** \`WIRED\` ## Table: \`permissions\` - **Ownership Scope:** WORKSPACE_GLOBAL - **RLS Policies Declared:** None - **Tenant RLS Policy Coverage:** Not applicable (WORKSPACE_GLOBAL) - **Migration Coverage:** Not applicable (WORKSPACE_GLOBAL) - **Runtime Enforcement Verification:** Not applicable (WORKSPACE_GLOBAL) - **Status:** \`ORPHAN-TABLE\` (LEGACY-CANDIDATE) ## Table: \`position_observations\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`premium_audits\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`prompt_definitions\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`prompt_executions\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`prompt_schedules\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`prompts\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`ORPHAN-TABLE\` (LEGACY-CANDIDATE) ## Table: \`recommendation_observations\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`recommendations\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`ORPHAN-TABLE\` (LEGACY-CANDIDATE) ## Table: \`roles\` - **Ownership Scope:** WORKSPACE_GLOBAL - **RLS Policies Declared:** None - **Tenant RLS Policy Coverage:** Not applicable (WORKSPACE_GLOBAL) - **Migration Coverage:** Not applicable (WORKSPACE_GLOBAL) - **Runtime Enforcement Verification:** Not applicable (WORKSPACE_GLOBAL) - **Status:** \`ORPHAN-TABLE\` (LEGACY-CANDIDATE) ## Table: \`sessions\` - **Ownership Scope:** USER_OWNED - **RLS Policies Declared:** None - **Tenant RLS Policy Coverage:** Not applicable (USER_OWNED) - **Migration Coverage:** Not applicable (USER_OWNED) - **Runtime Enforcement Verification:** Not applicable (USER_OWNED) - **Status:** \`WIRED\` ## Table: \`system_configurations\` - **Ownership Scope:** UNRESOLVED - **RLS Policies Declared:** None - **Tenant RLS Policy Coverage:** Not evaluated (ownership unresolved) - **Migration Coverage:** Not evaluated (ownership unresolved) - **Runtime Enforcement Verification:** Blocked: ownership unresolved; no Global/tenant inference - **Status:** \`ORPHAN-TABLE\` (LEGACY-CANDIDATE) ## Table: \`technical_audits\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`tenant_quotas\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`tenant_subscriptions\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`topics\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`topics_entities\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Table: \`user_credentials\` - **Ownership Scope:** USER_OWNED - **RLS Policies Declared:** None - **Tenant RLS Policy Coverage:** Not applicable (USER_OWNED) - **Migration Coverage:** Not applicable (USER_OWNED) - **Runtime Enforcement Verification:** Not applicable (USER_OWNED) - **Status:** \`WIRED\` ## Table: \`user_profiles\` - **Ownership Scope:** USER_OWNED - **RLS Policies Declared:** None - **Tenant RLS Policy Coverage:** Not applicable (USER_OWNED) - **Migration Coverage:** Not applicable (USER_OWNED) - **Runtime Enforcement Verification:** Not applicable (USER_OWNED) - **Status:** \`WIRED\` ## Table: \`users\` - **Ownership Scope:** USER_OWNED - **RLS Policies Declared:** None - **Tenant RLS Policy Coverage:** Not applicable (USER_OWNED) - **Migration Coverage:** Not applicable (USER_OWNED) - **Runtime Enforcement Verification:** Not applicable (USER_OWNED) - **Status:** \`WIRED\` ## Table: \`visibility_scores\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`ORPHAN-TABLE\` (LEGACY-CANDIDATE) ## Table: \`websites\` - **Ownership Scope:** ORGANIZATION_SCOPED - **RLS Policies Declared:** 4 policy objects - **Tenant RLS Policy Coverage:** Complete (SELECT, INSERT, UPDATE, DELETE) - **Migration Coverage:** Complete (ENABLE + FORCE in checked-in journal) - **Runtime Enforcement Verification:** Not verified by static generation; see PostgreSQL isolation suite - **Status:** \`WIRED\` ## Summary - Total Tables: 72 - WIRED Tables: 61 - ORPHAN-TABLE (LEGACY-CANDIDATE) Tables: 11`
  },
  {
    slug: "table-ownership-registry",
    titleEn: "Canonical Table Ownership Registry",
    titleFa: "Canonical Table Ownership Registry",
    category: "database",
    categoryFa: "Database",
    snippet: `# Canonical Table Ownership Registry  **Status:** SCR-001 Stage 2   **Workspace source:** database/schema/index.ts and its canonical modular schema sources, including database/schema/users.ts, database/schema/organization-table.ts, database/schema/api-keys.ts, and database/schema/user-profile.ts. The canonical barrel re-exports every table; Drizzle configuration consumes the barrel only.   **Platform Admin source:** database/platform-admin/schema/index.ts  ## Purpose and authority  scripts/database/table-ownership-registry.ts`
  },
  {
    slug: "OXENN_MVP_PRODUCT_SPECIFICATION",
    titleEn: "OXENN — MVP Product Specification",
    titleFa: "OXENN — MVP Product Specification",
    category: "product",
    categoryFa: "Product",
    snippet: `# OXENN — MVP Product Specification  **Document status:** Owner-approved product scope   **Specification version:** 1.0   **Effective date:** 2026-11-12   **Product:** OXENN — Product & Market Improvement Intelligence Platform   **Repository:** \`DiabloNova/oxenn\`   **Authority:** Owner approval recorded in Stele \`KNOW-66\`, together with the independent-service decision \`KNOW-25\` (version 2), authenticated-access decision \`KNOW-64\`, and the product-to-engineering mapping in \`DOC-67\` (version 4). `
  },
  {
    slug: "product",
    titleEn: "OXENN Product Documentation",
    titleFa: "OXENN Product Documentation",
    category: "product",
    categoryFa: "Product",
    snippet: `# OXENN Product Documentation  This directory contains the canonical product-level requirements and product decision references.  ## Current product authority  - [OXENN MVP Product Specification](./OXENN_MVP_PRODUCT_SPECIFICATION.md) — owner-approved product definition, target customers, Offer model, independent services, user journey, evidence policy, MVP boundaries, and acceptance criteria FR-01–FR-11. - [OXENN Product Architecture](../architecture/OXENN_PRODUCT_ARCHITECTURE.md) — nine product`
  },
  {
    slug: "PHASE-01-PRODUCT-DESIGN-AUDIT",
    titleEn: "Phase 01 — Product and Design Audit",
    titleFa: "Phase 01 — Product and Design Audit",
    category: "redesign",
    categoryFa: "redesign",
    snippet: `# Phase 01 — Product and Design Audit  **Project:** Oxenn / اوژن   **Repository:** https://github.com/DiabloNova/oxenn   **Baseline branch:** \`main\`   **Execution branch:** \`redesign/oxenn-world-class-experience\`   **Audit date:** 2026-10-29   **Status:** Repository/source inspection completed for the first audit pass. Route-by-route reconciliation and executable baseline checks remain open.  ## 1. Scope and method  This audit checks the existing repository entry points, shared styles, locale/theme/navigation`
  },
  {
    slug: "PHASE-01-STYLEGUIDE-AND-CODEBASE-AUDIT",
    titleEn: "Phase 01 — Existing Product & Design-System Audit",
    titleFa: "Phase 01 — Existing Product & Design-System Audit",
    category: "redesign",
    categoryFa: "redesign",
    snippet: `# Phase 01 — Existing Product & Design-System Audit  **Product:** Oxenn / Seorchable   **Repository:** DiabloNova/oxenn   **Branch:** \`redesign/oxenn-world-class-experience\`   **Audit scope:** Existing homepage, shared navigation, theme/locale provider, typography configuration, tokens, marketing components, and the supplied Product UI Styleguide image.   **Status:** Source inspection completed for the files listed below. No production UI code was changed in this phase.  ## 1. Design brief groun`
  },
  {
    slug: "PHASE-02-CREATIVE-DIRECTION",
    titleEn: "Phase 02 — Creative Concept and Design Direction",
    titleFa: "Phase 02 — Creative Concept and Design Direction",
    category: "redesign",
    categoryFa: "redesign",
    snippet: `# Phase 02 — Creative Concept and Design Direction  **Concept name:** Signal Atlas — Oxenn's Living Digital Twin   **Design thesis:** Turn fragmented search and AI visibility signals into a clear model of where a brand stands, what is missing, and what to do next.   **Reference concept:** The generated Oxenn homepage image shared in the project conversation (1536 × 1024). It is an art-direction reference, not a production screenshot or proof of shipped functionality.  ## 1. Brand principles  1. `
  },
  {
    slug: "CSP_REPORTING",
    titleEn: "CSP Report-Only Discovery",
    titleFa: "CSP Report-Only Discovery",
    category: "security",
    categoryFa: "Security",
    snippet: `# CSP Report-Only Discovery  ## Scope  Content Security Policy reporting is enabled only for requests that execute in the Vercel \`preview\` environment. Production and local development receive no CSP reporting headers. No enforcing \`Content-Security-Policy\` header is introduced.  The Preview policy is a deliberately narrow discovery baseline. It permits same-origin resources, plus data/blob URLs for images, data URLs for fonts, and blob workers. It does not grant wildcard hosts or unsafe inline/eval`
  },
  {
    slug: "PLATFORM_ADMIN_AUTHENTICATION",
    titleEn: "Platform Admin Authentication and Persistence Boundary",
    titleFa: "Platform Admin Authentication and Persistence Boundary",
    category: "security",
    categoryFa: "Security",
    snippet: `# Platform Admin Authentication and Persistence Boundary  **Status:** Stage 2 implementation is present in the repository. Production authentication remains disabled until a dedicated database, OIDC provider registration, runtime secrets, and the first explicitly provisioned account are configured.  ## 1. Trust boundary  Platform Admin authentication is independent from Workspace authentication. It does not read \`oxenn_session\`, \`organization_members.role\`, Workspace session snapshots, \`admin_users\`,`
  },
  {
    slug: "RBAC_MODEL",
    titleEn: "Role-Based Access Control (RBAC) Model",
    titleFa: "Role-Based Access Control (RBAC) Model",
    category: "security",
    categoryFa: "Security",
    snippet: `# Role-Based Access Control (RBAC) Model  This document describes Workspace RBAC and the separately defined Platform Admin RBAC. They have different principals, role authorities, scopes, and enforcement status. There is no implicit mapping between them.  ## 1. Workspace RBAC  ### Roles  The Workspace role union in \`src/types/auth.ts\` defines:  | Role | Intended scope | Current authority | |---|---|---| | \`viewer\` | Read-oriented access in a workspace | \`organization_members.role\` | | \`workspace_admin\``
  },
  {
    slug: "security",
    titleEn: "Security Documentation",
    titleFa: "Security Documentation",
    category: "security",
    categoryFa: "Security",
    snippet: `# Security Documentation  This section documents Oxenn's security boundaries, authorization models, and implementation status. It distinguishes repository-level code from capabilities that are only defined or scaffolded. Static source declarations do not prove deployed runtime state.  ## Status dictionary  - **Implemented**: the repository contains an enforcement path for the described boundary. This does not, by itself, prove deployed configuration or database state. - **Defined-only**: types, `
  },
  {
    slug: "SECURITY_MODEL",
    titleEn: "Security Architecture Model",
    titleFa: "Security Architecture Model",
    category: "security",
    categoryFa: "Security",
    snippet: `# Security Architecture Model  This document distinguishes the two authorization contexts in Oxenn and describes what the repository currently implements. A role name in one context does not grant a role or permission in the other context.  ## 1. Authorization boundaries  Oxenn has two distinct authorization models:  1. **Workspace authorization** governs customer/user access within an organization workspace. Its current role authority is \`organization_members.role\`. 2. **Platform Admin authoriz`
  },
  {
    slug: "kg-migration-auditor-and-backfill",
    titleEn: "Workspace Knowledge Graph Migration Auditor and Backfill",
    titleFa: "Workspace Knowledge Graph Migration Auditor and Backfill",
    category: "security",
    categoryFa: "Security",
    snippet: `# Workspace Knowledge Graph Migration Auditor and Backfill  ## Purpose  Workspace Knowledge Graph migrations must not use an unscoped \`UPDATE\` under forced Row Level Security (RLS). The ordinary Workspace migrator remains subject to tenant RLS. A separate, read-only auditor checks global integrity, while the Backfill uses the ordinary migrator one tenant at a time.  The tool is \`pnpm db:kg-integrity\`:  - \`pnpm db:kg-integrity audit\` performs a read-only global audit. - \`pnpm db:kg-integrity back`
  },
  {
    slug: "privileged-paths",
    titleEn: "Privileged Database Paths",
    titleFa: "Privileged Database Paths",
    category: "security",
    categoryFa: "Security",
    snippet: `# Privileged Database Paths  This document inventories the registered \`runWithSystemContext\` purpose tags, their verified direct call sites, and the database tables observed in those call paths. It is a documentation and audit-metadata inventory; the \`allowedTables\` field in the registry is recorded in the privileged-access audit event and is **not** a SQL table allowlist or an enforcement boundary. Each outer system-context lease also writes an \`audit_records\` entry after its transaction outcom`
  },
  {
    slug: "services",
    titleEn: "Service Documentation",
    titleFa: "Service Documentation",
    category: "services",
    categoryFa: "Services",
    snippet: `# Service Documentation  This section describes the internal application services, their boundaries, and responsibilities.  ## Status Dictionary - **Implemented**: Verified existing service. - **Partial**: Service exists but is missing functionality. - **Planned**: Not currently implemented.  ## Core Services  ### Asynchronous Job Processing (\`src/services/jobs/\`) Defines a canonical, infrastructure-agnostic background processing boundary via \`IJobQueue\`, \`IJobExecutor\`, and \`IJobRepository\` int`
  },
  {
    slug: "PR-137-derived-chunk-overlap",
    titleEn: "PR #137 — Derived Chunk Overlap Remediation",
    titleFa: "PR #137 — Derived Chunk Overlap Remediation",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# PR #137 — Derived Chunk Overlap Remediation  **Date:** 2026-11-13   **Repository:** \`DiabloNova/oxenn\`   **Branch:** \`review/058-src-012\`   **Pull request:** [#137](https://github.com/DiabloNova/oxenn/pull/137)   **Review finding:** [discussion_r4564611228](https://github.com/DiabloNova/oxenn/pull/137#discussion_r4564611228)  ## Objective and invariant  Ensure an omitted overlap for custom chunk sizes remains proportional to the chunk size, preserves room for new content and the joining separa`
  },
  {
    slug: "api-keys-prefix-index-reconciliation",
    titleEn: "Remove Redundant API-Key Prefix Index",
    titleFa: "Remove Redundant API-Key Prefix Index",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# Remove Redundant API-Key Prefix Index  ## Finding  The api_keys prefix column already has a uniqueness constraint, which PostgreSQL backs with a unique index. A separate non-unique index on the same prefix column duplicates that index for the same leading-column lookup pattern. This change removes only the redundant non-unique index and preserves the uniqueness guarantee.  ## Implementation  - Removed the standalone prefix index declaration from the current Drizzle schema. - Added migration 0013`
  },
  {
    slug: "pr-146-graph-ingestion-remediation-2026-11-17",
    titleEn: "PR #146 — Graph provenance and ingestion remediation",
    titleFa: "PR #146 — Graph provenance and ingestion remediation",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# PR #146 — Graph provenance and ingestion remediation  ## Scope  This report records the database/ingestion work performed after refreshing PR #146 from \`main\` at commit \`46d0e80d34fb432457e9d89781acd88d9ad96ac3\`.  ## Changes  - Relationship provenance is now represented as the server-managed JSONB array \`source_chunk_ids\`. New graph upserts append the current source atomically in PostgreSQL, and an edge-scoped transaction advisory lock serializes concurrent upserts. Extraction output cannot su`
  },
  {
    slug: "pr-191-review-findings-remediation",
    titleEn: "PR #191 review findings remediation",
    titleFa: "PR #191 review findings remediation",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# PR #191 review findings remediation  Status: Stages 1–4 validation performed on PR head 58c782fdce5ad5b926754c4f765863fe1cf6338f. Stage 3's PostgreSQL integration suite passed in GitHub Actions; Stage 4's source, test, database and migration checks passed. The first final no-drift guard identified two generated documentation artifacts that had not yet been refreshed; their official generator outputs are included in the Stage 4 follow-up commit.  ## Findings and changes  | Finding | Result | | `
  },
  {
    slug: "registration-migration-0016-snapshot-ownership-integrity",
    titleEn: "Registration Migration 0016: Snapshot and Ownership Integrity",
    titleFa: "Registration Migration 0016: Snapshot and Ownership Integrity",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# Registration Migration 0016: Snapshot and Ownership Integrity  ## Scope  Audited only the Workspace migration journal, Drizzle snapshot lineage, migration 0016, the user_profiles and users schema declarations, the canonical schema barrel, and the table-ownership registry on the registration-verification branch.  ## Findings  - The current database/drizzle/meta/_journal.json parses as valid JSON. Its 17 entries have sequential indexes 0 through 16, and every journal tag has a corresponding SQL `
  },
  {
    slug: "task-106-isolation-safety-implementation",
    titleEn: "TASK-106 — Disposable PostgreSQL Test Harness Safety Remediation",
    titleFa: "TASK-106 — Disposable PostgreSQL Test Harness Safety Remediation",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# TASK-106 — Disposable PostgreSQL Test Harness Safety Remediation  **Date:** 2026-11-29   **Branch:** \`feat/task-106-stage-3-closeout-2026-11-29\`   **Base:** \`main@d55cdf453d98f38aacf041fd1de72f6fe04ec3b1\`   **Status:** IMPLEMENTED — CI VERIFIED (2026-11-29)   **Scope:** The two mandatory test-safety prerequisites recorded in the Stage 3 design review. No schema, migration, production, or Neon database changes.  ## 1. Environment-independence assessment  ### Verified repository/CI facts  - \`.github/workflows/ci.yml\``
  },
  {
    slug: "task-106-stage-3-closeout-plan",
    titleEn: "TASK-106 Stage 3 — Remaining Work Plan and Closeout Gates",
    titleFa: "TASK-106 Stage 3 — Remaining Work Plan and Closeout Gates",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `> **Owner decision correction — 2026-12-05:** OXENN has no Project domain entity. The canonical ownership model is User membership → Workspace → zero or one Website → Pages (Pages belong to an existing Website). Workspace creation during signup is independent of later Website connection through **My Brand**. This correction supersedes earlier Website-as-Project, multiple-Websites-per-Workspace, and Website-first Workspace provisioning wording. Operation targets and Optimization Scope reference a`
  },
  {
    slug: "task-106-stage-3-design-review",
    titleEn: "TASK-106 Stage 3 — Design-Only Review Addendum",
    titleFa: "TASK-106 Stage 3 — Design-Only Review Addendum",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `> **Owner decision correction — 2026-11-30:** OXENN has no Project domain entity. The current canonical model is User membership → Workspace → exactly one Website → Pages. All earlier uses of “Project-scoped” in this review are superseded by “Website-scoped”; “DB test project” refers only to the Vitest test project and is unrelated. The current main baseline is \`a6b2a5f7fb23a03e66bfb894d956b9650b9f7bee\`. This addendum does not authorize a migration or operational database change.  # TASK-106 Sta`
  },
  {
    slug: "website-page-repository-alignment",
    titleEn: "Website and Page Repository Alignment — Stage 3",
    titleFa: "Website and Page Repository Alignment — Stage 3",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# Website and Page Repository Alignment — Stage 3  Branch: feat/stage-3-domain-model-foundation-2026-11-23  ## Current canonical correction — 2026-12-05  This report contains historical implementation observations and an earlier owner-decision section. The following is the current authoritative contract and supersedes any conflicting statements below:  - OXENN has no Project domain entity. A Workspace may own **zero or one Website**. Signup creates the Workspace independently; the user connects `
  },
  {
    slug: "phase-2-code-security",
    titleEn: "Phase 2 — Code Security (H1, M8)",
    titleFa: "Phase 2 — Code Security (H1, M8)",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# Phase 2 — Code Security (H1, M8)  **Status: INCOMPLETE — VERIFICATION PENDING**   **Date:** 2026-10-19   **Repository:** [DiabloNova/oxenn](https://github.com/DiabloNova/oxenn)   **Remediation source:** [Oxenn Audit Report and Remediation Plan](https://github.com/DiabloNova/oxenn-remediation-kit/blob/main/Audit.md), [PATCH-LlmAnalyticsPanel-XSS.md](https://github.com/DiabloNova/oxenn-remediation-kit/blob/main/PATCH-LlmAnalyticsPanel-XSS.md)   **Branch:** \`fix/audit-remediation-p2\`   **Pull req`
  },
  {
    slug: "pr-146-dashboard-audit-remediation-2026-11-17",
    titleEn: "PR #146 — Dashboard and UI remediation",
    titleFa: "PR #146 — Dashboard and UI remediation",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# PR #146 — Dashboard and UI remediation  ## Scope  This report records the frontend and dashboard work performed after refreshing PR #146 from \`main\` at commit \`46d0e80d34fb432457e9d89781acd88d9ad96ac3\`.  ## Changes  - Removed optimistic global language state during route changes. The route locale remains authoritative until Next.js commits the destination; a cancelled navigation no longer leaves a stale language preference. - Kept document theme classes synchronized with the active theme throu`
  },
  {
    slug: "pr-98-language-routing-navigation-flash",
    titleEn: "PR #98 — Language routing and workspace navigation flash",
    titleFa: "PR #98 — Language routing and workspace navigation flash",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# PR #98 — Language routing and workspace navigation flash  **Status:** IMPLEMENTED — automated checks passed on source commit \`ebe2e470a8a2f78c7e85df3da5216826799fd0db\`; manual visual verification of the protected Vercel preview remains unavailable.  **Scope:** \`fix/language-toggle-route-sync\` (PR #98). This task covers the floating-navigation flash during route transitions, all navigation initiators associated with that dock, and the contract for unprefixed application paths.  ## Invariant  A `
  },
  {
    slug: "site-map-information-architecture-audit",
    titleEn: "Site Map and Product Information Architecture Audit — Oxenn / Seorchable",
    titleFa: "ممیزی معماری اطلاعات و نقشه سایت Oxenn / Seorchable",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# ممیزی معماری اطلاعات و نقشه سایت Oxenn / Seorchable  - تاریخ بررسی: ۲۰۲۶-۱۰-۲۹ - شاخه ممیزی: \`docs/site-map-and-product-information-architecture\` - شاخه مبنا: \`main\` - commit مبنا: \`0a85219c90ccba91d0f796dc6cdd344d84b6e003\` - نوع اقدام: بررسی و مستندسازی فقط؛ هیچ صفحه، مسیر برنامه یا رفتار اجرایی در این شاخه تغییر نکرده است.  ## 1. تصمیم‌های معماری که باید رعایت شوند  1. «راهکارها و خدمات» فقط سطح معرفی، توضیح ارزش، مخاطب هدف، موارد استفاده، وضعیت عرضه و CTA است. کار واقعی با ابزارها در داشبور`
  },
  {
    slug: "phase-3-repository-configuration-hygiene",
    titleEn: "Phase 3 — Repository and Configuration Hygiene",
    titleFa: "Phase 3 — Repository and Configuration Hygiene",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# Phase 3 — Repository and Configuration Hygiene  **Status:** INCOMPLETE — VERIFICATION PENDING   **Date:** 2026-10-21   **Repository:** [DiabloNova/oxenn](https://github.com/DiabloNova/oxenn)   **Remediation source:** [Audit.md](https://github.com/DiabloNova/oxenn-remediation-kit/blob/main/Audit.md), [README-FIXES.md](https://github.com/DiabloNova/oxenn-remediation-kit/blob/main/README-FIXES.md)   **Branch:** \`fix/audit-remediation-p3\`   **Base commit:** \`641b1fcb18a62e520a463b546240239b952836c2\``
  },
  {
    slug: "pr-113-phase-0-baseline-verification",
    titleEn: "PR #113 — Phase 0 Baseline and Documentation Link Guards",
    titleFa: "PR #113 — Phase 0 Baseline and Documentation Link Guards",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# PR #113 — Phase 0 Baseline and Documentation Link Guards  **Status:** SUCCESS — verification passed in CI run [#607](https://github.com/DiabloNova/oxenn/actions/runs/42088444363).   **Date:** 2026-11-05   **Branch:** \`mvp/phase-0-scope-baseline\`   **PR:** [#113](https://github.com/DiabloNova/oxenn/pull/113)   **Verified implementation commit:** \`97ba159c2f73536b42e3aad2d7f31c440254a586\`  ## Scope  Implement only the two documentation-quality suggestions raised during PR review:  1. Keep the Ph`
  },
  {
    slug: "audit-gate-stage3-regression-tests",
    titleEn: "Stage 3 — Audit Gate Regression Tests and Verification",
    titleFa: "Stage 3 — Audit Gate Regression Tests and Verification",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# Stage 3 — Audit Gate Regression Tests and Verification  **Status:** SUCCESS (Stage 3 verification passed)   **Date:** 2026-10-19   **PR:** [#86](https://github.com/DiabloNova/oxenn/pull/86)   **Branch:** \`fix/audit-remediation-p1-v1.1\`   **Verified implementation commit:** \`0e439e087922245f29476acc946374c6fe6aef0a\`  ## Invariant  The dependency audit gate must never interpret missing, empty, malformed, or ambiguous severity/patch metadata as safe evidence. Critical/high findings may be risk-ac`
  },
  {
    slug: "doc-008-platform-admin-boundary-stage-1",
    titleEn: "DOC-008 — Platform Admin Boundary (Stage 1) Report",
    titleFa: "DOC-008 — Platform Admin Boundary (Stage 1) Report",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# DOC-008 — Platform Admin Boundary (Stage 1) Report  **Status:** COMPLETE — Stage 1 implementation only. The later identity-provider and persistence integration stage has not started and requires separate user approval.  ## Objective and invariant  Establish a server-only Platform Admin authorization boundary that denies by default and cannot derive Platform Admin authority from Workspace sessions, Workspace roles, or caller-supplied actor fields.  ## Implementation  Created src/features/admin/security/platform-admin.server.ts.`
  },
  {
    slug: "doc-008-platform-admin-boundary-stage-2",
    titleEn: "DOC-008 — Platform Admin Boundary (Stage 2) Report",
    titleFa: "DOC-008 — Platform Admin Boundary (Stage 2) Report",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# DOC-008 — Platform Admin Boundary (Stage 2) Report  **Status:** Implementation committed to the existing Stage 2 branch; runtime activation and PR approval remain pending.  ## Scope and sequencing  Stage 1 was merged through PR #127. The existing \`feat/022-doc-008-platform-admin-identity\` branch was updated from \`main\` before Stage 2 work resumed. No additional branch or pull request was created. All Stage 2 changes are intended for the existing PR #128.  ## Implemented  - Added a provider-agn`
  },
  {
    slug: "zod-firecrawl-remediation",
    titleEn: "Firecrawl and Zod dependency remediation",
    titleFa: "Firecrawl and Zod dependency remediation",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# Firecrawl and Zod dependency remediation  **Status:** Dependency remediation and Cubic follow-up fixes passed CI on code head \`ae0eaacd3fde95eb6750cd15da91706792fb06af\`; PR #99 remains unmerged pending review. **Date:** 2026-10-25 **Branch:** fix/firecrawl-zod-remediation  ## Invariant  Every installed Zod runtime version in the resolved dependency graph must be outside the affected range of GHSA-mrhx-c7xc-m3w5, and Firecrawl crawl behavior must remain compatible. The dependency audit gate mus`
  },
  {
    slug: "conductor-review-fixes",
    titleEn: "Conductor PR #57 review fixes",
    titleFa: "Conductor PR #57 review fixes",
    category: "tasks_reports",
    categoryFa: "tasks_reports",
    snippet: `# Conductor PR #57 review fixes  - **Status:** SUCCESS (documentation correction; controller review and writeback pending). - **Invariant:** retries require reconciliation; authority and confidentiality stay explicit;   evidence fits the medium; physical safety is context-specific; dependency arithmetic includes   relationship and lag; whole-project startup and applicable commercial gates remain intact. - **Implementation:** issues 1–20 applied separately, in order, to the eight guidance files u`
  },
  {
    slug: "user-guides",
    titleEn: "User Guides",
    titleFa: "User Guides",
    category: "user-guides",
    categoryFa: "User Guides",
    snippet: `# User Guides  This section provides user-facing documentation for navigating and operating Seorchable.  ## Status Dictionary - **Implemented**: Verified user workflows supported by the UI/backend. - **Partial**: Workflow is accessible but missing edge cases or polished UI. - **Planned**: Not currently implemented.  ## Core Concepts & Workflows  ### Dashboard Navigation The platform offers an authenticated unified Dashboard Shell with collapsible responsive sidebars, directional support (RTL/LTR),`
  },
];
