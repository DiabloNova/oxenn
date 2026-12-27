# Oxenn Project Documentation

This section contains the current MVP authorities, historical engineering records, roadmaps, execution logs, and audits. Product scope, engineering baseline, and repository implementation status are separate documents and must not be conflated.

## Current official MVP documents

- [OXENN MVP Product Specification](../product/OXENN_MVP_PRODUCT_SPECIFICATION.md): owner-approved product definition, customer groups, Offer model, independent OXENN services, product lifecycle, evidence requirements, scope boundaries, and FR-01–FR-11.
- [OXENN MVP Engineering Baseline](./MVP_ENGINEERING_BASELINE.md): repository snapshot, implementation evidence, gaps, delivery stages, and verification/release gates.
- [Product Readiness Evidence System](../architecture/PRODUCT_READINESS_EVIDENCE_SYSTEM.md): automated per-commit repository inventory and CI evidence; generated reports are artifacts rather than manually maintained status documents.

The Product Specification defines what the MVP must do. The Engineering Baseline describes what the inspected repository does and does not yet demonstrate.

## Historical and supporting records

- `audit/`: point-in-time audits and historical security/tenant-isolation remediation records. These are evidence records, not current MVP scope authorities.
- `roadmap/`: product evolution and execution roadmaps; treat dated plans as point-in-time planning unless explicitly reconfirmed.
- `tasks/`: historical task instructions and implementation notes.
- `tasks_reports/`: task completion and verification reports.

The former Phase 0 two-journey MVP scope document has been retired from the current documentation set. The earlier security/tenant-isolation work is retained as a historical remediation record under `audit/`; its original release status and results are point-in-time evidence only.
