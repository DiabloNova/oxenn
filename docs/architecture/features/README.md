# Feature Architectures

This directory contains architectural documentation specific to feature domains and services, originally co-located with the source code.

These documents outline domain models, service boundaries, event pipelines, and AI intelligence pipeline structures.

## Cross-cutting domain contracts

- [Optimization Scope and Operation Run Contract](./OPTIMIZATION_SCOPE_CONTRACT.md) — Stage 3 contract for Website-scoped operation runs, whole-website/single-page/selected-pages targeting, Workspace and Website integrity, scope immutability, and result attribution.
- [Website Operation and Optimization Scope Mapping](./OPERATION_SCOPE_MAPPING.md) — Stage 3 inventory of Website-scoped and Brand-scoped operations, their execution/result records, Scope compatibility, persistence blockers, and integration order.
- [Workspace–Website Domain Contract](./WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md) — canonical one-Website-per-Workspace model and tenant/data-isolation boundary.

## AI intelligence proposals

- [Oxenn ClaimTrace — Technical RFC & Innovation Specification](./OXENN_CLAIMTRACE_TECHNICAL_RFC.md) — proposed temporal claim-propagation and evidence-lineage engine; research status, prior-art limits, architecture, measurement semantics, security boundaries, and staged validation plan. This is a proposal, not an implemented capability.
