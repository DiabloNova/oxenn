# OXENN Architecture Documentation

This section describes the technical architecture of OXENN. It documents the intended architecture and the structures present in the repository; it does not by itself certify production readiness.

## Status dictionary

- **Planned:** target architecture or requirement with no complete implementation evidence.
- **In progress:** implementation exists but the required workflow or boundary is incomplete.
- **Implemented:** repository code exists for the described behavior; verification may still be pending.
- **Verified:** the relevant behavior passed its defined repository or controlled-environment checks.
- **Live:** the production-connected behavior was directly verified.
- **Unknown:** the available evidence is insufficient.

## System overview

OXENN is a TypeScript/Next.js application whose product architecture is organized around nine interconnected domains. PostgreSQL/Drizzle schema and migrations are repository artifacts; they do not prove a connected or migrated production database.

## Core architecture areas

### [Oxenn Development Control Plane (ODCP)](./ODCP_ARCHITECTURE.md)
Internal, manual-only engineering control plane. See the [source authority policy](./ODCP_SOURCE_AUTHORITY.md), the [explicit source catalog](./ODCP_SOURCE_CATALOG.json) and [catalog schema](./ODCP_SOURCE_CATALOG.schema.json), [implementation plan](./ODCP_IMPLEMENTATION_PLAN.md), [repository inventory design](./ODCP_REPOSITORY_INVENTORY.md), [repository inventory schema](./ODCP_REPOSITORY_INVENTORY.schema.json), the [reconciliation design](./ODCP_RECONCILIATION.md), the [requirement mapping registry](./ODCP_REQUIREMENT_MAPPINGS.json), the [mapping registry schema](./ODCP_REQUIREMENT_MAPPINGS.schema.json), the [reconciliation report schema](./ODCP_RECONCILIATION.schema.json), the [repository understanding and dependency-impact design](./ODCP_REPOSITORY_UNDERSTANDING.md), its [report schema](./ODCP_REPOSITORY_UNDERSTANDING.schema.json), and [delivery contract schema](./ODCP_DELIVERY_CONTRACT.schema.json), plus the [document structural parsing contract](./ODCP_DOCUMENT_STRUCTURE.md). ODCP is not a customer-facing product domain and does not autonomously select, authorize, merge, or deploy work.

### [Product architecture](./OXENN_PRODUCT_ARCHITECTURE.md)
The nine product domains, service catalog, cross-cutting platform capabilities, execution boundaries, and product/technical principles.

### [Database architecture](./database/README.md)
The canonical Drizzle schema, generated ownership inventory, migration journal, reference matrix, and data contract define the repository database design. Consult [Database Reference Matrix](../database/reference-matrix.md) and [Canonical Data Contract](../database/canonical-data-contract.md) for current per-table metadata. Repository declarations do not prove live database state.

### [Feature architecture](./features/README.md)
Detailed component and service architecture, including AI visibility, acquisition, background processing, and domain models.

### [Workspace–Website domain contract](./features/WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md)
The canonical owner-approved model: each persisted Workspace owns exactly one Website, and all Website data remains isolated within that Workspace.

### [Dashboard shell](./DASHBOARD_SHELL_ARCHITECTURE.md)
Unified authenticated-dashboard information architecture and shell behavior.

### [Caching and cost control](./CACHING_AND_COST_CONTROL.md)
Caching strategy, resource limits and cost-control guidance.

### [Observability and governance](./OBSERVABILITY_AND_GOVERNANCE.md)
Operational observability, reliability and governance guidance.

### [Security and operations](../security/README.md)
Authentication, authorization, tenant isolation, safe outbound acquisition, observability, reliability, and operational verification.

The canonical transaction-local tenant context is `app.current_tenant_id`; it is set by trusted server-side request context and must not be accepted from caller-controlled identity fields.
