# OXENN — Product Overview

**Version:** 1.0  
**Status:** Product overview based on approved scope; implementation claims remain subject to technical evidence  
**Language:** English; secondary version aligned with the Persian master  
**Date:** 2026-12-01

## 1. Product definition

OXENN is a Product & Market Improvement Intelligence Platform. It is intended to help businesses assess an existing product or service, understand its market and competitive context, identify supportable gaps and opportunities, and formulate reviewable improvement plans.

The product should help decision-makers distinguish between:
- observed data and its source;
- analysis or interpretation derived from data;
- a hypothesis that has not yet been tested;
- missing, invalid, stale, or unverified information;
- a recommendation or action that requires customer approval.

Core principle: **UNKNOWN is not ZERO**. Missing data must not be silently converted into a zero score, negative finding, or definitive claim.

## 2. Problem and intended value

The problem hypothesis is that some businesses collect information about product performance and improvement priorities from disconnected tools and sources, and may struggle to turn that information into clear decisions.

Intended OXENN value:
1. Provide a structured framework for assessing a product or service.
2. Connect findings to evidence, sources, and confidence levels.
3. Help identify more consequential gaps and opportunities.
4. Present explainable, reviewable recommendations.
5. Support decision and improvement-plan follow-up, but only where the relevant capabilities have actually been implemented and tested.

These are design objectives, not proven outcomes. Customer pilots and evidence are required before claiming realized value.

## 3. Product scope

### 3.1 Track one: Digital Product Assessment

This track contains three independent services:

| Service | General assessment area | Claim boundary |
|---|---|---|
| SEO | Discoverability and technical/content status in search engines | Results depend on accessible data, tools, and measurement methodology. |
| AEO | Content structure and answer-readiness for answer-oriented experiences | Coverage and results must be reported with explicit sources and tests. |
| GEO | Visibility and citability in AI-assisted search and answer experiences | No ranking or appearance is guaranteed. |

**Digital Visibility Suite** is an optional bundle combining these services. It is not mandatory when purchasing an individual service.

### 3.2 Track two: Product Value & Competitiveness Assessment

This track is intended to assess a product or service in relation to:
- Offer definition and intended customer;
- problem and value proposition;
- market context and alternatives;
- competitive comparison with sources and limitations;
- potential gaps in value communication and competitive position;
- questions requiring more data and testable hypotheses.

Competitive analysis must only be described as an actual observation when its source and collection path are traceable. Simulated or heuristic output must be labeled and must not be presented as market evidence.

### 3.3 Broader journey: Product Assessment & Improvement

This optional journey may connect assessments to recommendations, priorities, and an improvement plan. It is **not** a prerequisite for standalone SEO, AEO, or GEO services.

Recommendations and plans are for customer review and approval. The current product definition does not promise automatic execution of website changes, campaigns, pricing changes, product changes, or other external actions.

## 4. Conceptual domain model

### Offer
Something a seller or provider offers. It has exactly one of three natures:
1. Physical product;
2. Digital product;
3. Service.

Sales channels are separate from Offer nature. Social commerce may be a channel or selling context, but it is not a fourth Offer nature.

### PIP — Product Information Profile
A versioned, reviewable description of an Offer and its commercial context. A PIP must not be confused with a measured baseline, an audit result, or a market benchmark.

### Assessment / Finding / Evidence
- Assessment: the scope and execution of a defined evaluation.
- Finding: an observation or conclusion with explicit status, scope, and confidence.
- Evidence: the source and data supporting a finding.
- Recommendation: an explainable proposal connected to evidence and limitations.

### Growth Plan / Task / Outcome
The target product domain may connect an improvement plan to tasks and intended outcomes. Their presence in a specification alone does not prove end-to-end implementation.

## 5. Audience and market priority

- Initial market: Iran.
- First-wave customer group: digital businesses.
- Agencies: second stage, after validation with direct customers.
- Primary language: Persian.
- English: secondary language for future international communication and expansion.

The precise ICP subsegment, buyer role, business size, and entry problem must be selected through customer discovery.

## 6. Target experience flow

The intended conceptual flow may include:

1. **Context definition:** select an Offer and provide basic information and assessment goals.
2. **Scope selection:** choose an assessment type or standalone service.
3. **Data intake:** collect permitted data and record source, timestamp, and limitations.
4. **Analysis:** distinguish observations, interpretations, and hypotheses.
5. **Reporting:** present findings, evidence, uncertainty, and data gaps.
6. **Prioritization:** propose actions based on expected impact, urgency, effort/cost, and confidence.
7. **Customer review:** approve, reject, or revise recommendations.
8. **Follow-up:** where verified operational capabilities exist, record tasks and outcomes; otherwise present a proposed plan for customer use.

This is the target product experience. It must not be represented as a fully operational workflow until each stage is verified.

## 7. Quality and trust principles

- **Evidence first:** material findings should include a source or an explicit limitation.
- **Explicit uncertainty:** hypotheses, estimates, and incomplete data must be labeled.
- **No false precision:** scores and rankings require a valid method and supporting data.
- **No fabricated market facts:** demo, seeded, or synthetic data must never be presented as real market observations.
- **Customer control:** recommendations require review and approval before external action.
- **Traceability:** relevant source, timestamp, version, and changes should be traceable.
- **Privacy and least privilege:** data should be collected and processed only as needed and with appropriate authorization.

## 8. Implementation and readiness

The static engineering review dated 2026-12-01, based on a specific main-branch snapshot, recorded both existing pathways and material gaps:
- The reviewed Free Audit path had server-side authorization and a related test; the review did not rerun tests or verify runtime.
- Technical SEO could fall back to mock/heuristic behavior and fixed values.
- Competitive Analysis had simulated fallback behavior for some failures and best-effort persistence.
- AI Visibility included a Mock fallback; live connectivity across all paths was not verified.
- Some marketplace UI data came from in-memory maps, seeded plans, or fixed values.
- Canonical Offer/PIP/Growth Plan models and end-to-end workflows were not fully established in that review; some pages were placeholders.
- Tests, typecheck, lint, build, E2E, live providers, and production were not executed or verified in that review.

Therefore:
- Product scope may be described as defined.
- Code or pages may only be described with reference to the reviewed repository snapshot.
- Operational readiness, live accuracy, and launch readiness require execution-based verification and independent evidence.

## 9. What OXENN does not currently promise

- Guaranteed SEO rankings or appearance in AI answers.
- Guaranteed sales, revenue, traffic, or ROI growth.
- Complete live data for every market and competitor.
- Automatic execution of changes in customer websites or channels.
- Real-world analysis in paths that return mock or simulated output.
- Replacement of legal, financial, or business decision-makers.
- Public-launch readiness or complete delivery of every scoped capability.

## 10. Items to be completed later

Final UX, actual product screenshots, verified live paths, approved integrations, quality metrics, SLA, pricing, operational security, and pilot evidence **will be completed and updated later.**

Company, team, and contact details are maintained in the [Company Profile](./01-oxenn-company-profile.en.md).

## References

- [MVP Product Specification](../../product/OXENN_MVP_PRODUCT_SPECIFICATION.md)
- [Product Scope & Readiness](../strategy/02-product-scope-and-readiness.fa.md)
- [Claims & Evidence Register](../strategy/05-claims-and-evidence-register.fa.md)
- [Engineering Readiness Review](../strategy/06-current-engineering-readiness-review.fa.md)
