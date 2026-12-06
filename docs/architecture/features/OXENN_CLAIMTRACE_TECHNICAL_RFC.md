# Oxenn ClaimTrace — Technical RFC & Innovation Specification

**RFC ID:** OX-CT-001  
**Version:** 0.1.0  
**Prepared:** 2026-12-06  
**Repository baseline:** \`DiabloNova/oxenn\`, \`main\` at \`fceb1273926d34c7db1c93ea0480b1de664f09f9\`  
**Proposed branch:** \`feat/claimtrace-technical-rfc\`  
**Status:** PROPOSED — NOT IMPLEMENTED — NOT YET PRODUCT-APPROVED  
**Document class:** Architecture and research specification  
**Implementation scope of this RFC task:** Documentation only. No runtime, schema, migration, API, UI, provider, or deployment behavior is changed.

> **Innovation and IP disclaimer:** This RFC does not assert that ClaimTrace is the first system of its kind, that any component is globally novel, that a patent would be granted, or that implementation would be free of third-party intellectual-property constraints. The research below establishes material prior art and commercial overlap. The proposed differentiator is a research hypothesis requiring a broader patent landscape review, claim-by-claim legal analysis, and a working technical benchmark before it can support an exclusivity or patentability claim.

---

## 1. Executive summary

Oxenn ClaimTrace is proposed as a **temporal claim-propagation and evidence-lineage engine** for observing how factual assertions about a selected brand, product, or service change across public source material and externally generated AI answers over time.

ClaimTrace is not proposed as another generic fact-checker, citation counter, prompt tracker, or recommendation generator. Those capabilities already exist in research and commercial products. The proposed technical focus is narrower:

1. Represent a factual proposition as a versioned, scoped claim rather than an unstructured sentence.
2. Preserve immutable observations of that proposition in source snapshots and in live AI responses.
3. Align semantically equivalent claim observations across Persian and English, providers, prompt variants, and time without silently merging materially different claims.
4. Model the time-ordered relationship between a source revision and later answer-state transitions.
5. Measure **observed propagation delay**, stale-assertion persistence, cross-engine divergence, and the uncertainty of source-dependency assumptions.
6. Separate direct evidence, candidate evidence, source lineage hypotheses, statistical association, and experimentally supported causal effects.
7. Give the user a reviewable path from an observed claim change to the precise source versions and response excerpts that support the diagnosis.

The core proposed unit of value is a **Claim Propagation Record**:

- what proposition was observed;
- where and when it was observed;
- which exact content version or response run contained it;
- what scope, language, market, time interval, and qualifiers applied;
- what source relations are directly known versus inferred;
- how the claim state changed in later observations;
- how much observation coverage supports the conclusion;
- whether the conclusion is descriptive, associational, or experimentally supported.

The intended output is not a universal “truth score.” It is an auditable timeline with explicit coverage, uncertainty, source lineage, and limitations.

### 1.1 Proposed one-sentence product definition

**ClaimTrace measures how brand and product claims move, drift, persist, and change between versioned public evidence and repeated observations of external AI answers, while showing exactly what is observed and what remains uncertain.**

### 1.2 Recommendation

Proceed only to a staged research prototype after the owner has reviewed this RFC and the product scope, IP, privacy, and cost gates have been accepted. Do not begin with a new graph database, a new model provider, or broad schema migration. First prove that the proposed temporal measurements can be collected and reproduced using a small, explicitly selected set of live providers and controlled evidence sources.

---

## 2. Context and current Oxenn baseline

### 2.1 Product fit

The current owner-approved MVP specification defines OXENN as a Product & Market Improvement Intelligence Platform. It treats SEO, AEO, and GEO as independent services that may be purchased or activated separately. A GEO/AEO intelligence feature must therefore remain an optional, separately entitled capability; it must not make a comprehensive assessment or the entire visibility suite a prerequisite for an unrelated standalone service.

The product architecture already describes an evidence graph connecting products, sources, claims, observations, metrics, findings, recommendations, decisions, execution, and outcomes. It also requires observed facts, user-provided goals, inferences, assumptions, and predicted outcomes to remain distinguishable. ClaimTrace should implement a specific temporal intelligence capability within that architecture, not create a competing product model.

**Product approval is still required.** This RFC is an engineering proposal and does not change the approved MVP scope or commercial catalogue.

### 2.2 Relevant existing components

The following repository components provide integration points. Their existence does not prove that every associated capability is production-ready.

| Existing component | Verified role in the current repository | Proposed ClaimTrace use |
|---|---|---|
| AI Prompt Intelligence | Stores prompt definitions, prompt versions, resolved prompt snapshots, execution state, provider/model metadata, and response origin | Source of scheduled, versioned observation runs |
| Prompt executions | Includes provider, model, model version, response origin, response text, execution status, and timestamps | Immutable observation envelope; only eligible live executions become external-answer evidence |
| Citation Intelligence | Stores citation sources and occurrences, including the response execution, URL, position, excerpt, and time | Explicit citation observations and source references |
| AI Visibility Audit | Separates mention, entity recognition, citation, answer inclusion, and visibility | Existing measurements that may be linked to claim observations without treating them as proof of truth |
| Website and Page | Page records include normalized URL and content hash; Workspace has a one-Website ownership invariant | Owned-source identity and a starting point for immutable page-version capture |
| Safe crawler / acquisition | Provides bounded public-URL acquisition and SSRF controls | Controlled acquisition of permitted public source snapshots |
| Canonical Entities and extracted KG | Separates authoritative entities and relationships from extracted evidence graph rows | Entity resolution context; extracted graph rows must not automatically become canonical truth |
| PostgreSQL / Drizzle / pgvector | Existing persistence stack and canonical Drizzle schema | Initial storage candidate; no graph database is required by this RFC |

Relevant implementation and architecture references:

- [Prompt Intelligence Architecture](./AI_PROMPT_INTELLIGENCE_ARCHITECTURE.md)
- [AI Visibility Engine Architecture](./AI_VISIBILITY_ENGINE_ARCHITECTURE.md)
- [AI Citation Intelligence Architecture](./AI_CITATION_INTELLIGENCE_ARCHITECTURE.md)
- [AI Processing Pipeline Architecture](./AI_PIPELINE_ARCHITECTURE.md)
- [Knowledge Graph Design](./KNOWLEDGE_GRAPH_DESIGN.md)
- [Crawl Acquisition](./CRAWL_ACQUISITION.md)
- [Brand Evidence Data Model Follow-up](../brand-evidence-data-model-follow-up.md)

### 2.3 Repository facts and limitations that affect the design

1. The canonical application schema is Drizzle in \`database/schema/index.ts\`. Other modular files and legacy-shaped definitions must not be assumed to be the canonical schema without checking their exports and usage.
2. The current schema already stores prompt execution provenance, explicit citation occurrences, page content hashes, and extracted knowledge-graph observations. It does **not** establish a complete ClaimTrace model for immutable source versions, atomic claim identities, claim-version history, source-dependency alternatives, or claim propagation events.
3. A page content hash is useful for detecting a changed representation, but a hash alone is not an immutable, retrievable historical snapshot. A future implementation needs a rights-aware snapshot or locator strategy.
4. The current prompt-execution model distinguishes \`live\`, \`simulated\`, and \`unknown\` response origins. ClaimTrace must reject simulated and unknown-origin responses as evidence of what an external AI engine actually said.
5. Current provider catalog entries and adapters do not establish that all major commercial AI products are connected, available, or comparable. In particular, a model appearing in a catalogue is not proof of an active live integration.
6. Some current AI-intelligence paths still contain mock or synthetic behavior. The AEO content analysis service includes synthesized sample text, and the mock visibility provider emits canned sample-brand responses. These outputs are useful only in controlled tests and must never be promoted into production evidence.
7. The current citation-intelligence path already requires a successful live prompt execution before it creates citation evidence. ClaimTrace should preserve and strengthen that live-origin boundary.
8. The Brand Evidence follow-up records important ownership and provenance gaps between Brand, Project, Website, Page, crawl result, and supporting documents. A Brand Profile field is not automatically independent crawl evidence, and unknown legacy records must not be assigned to a Brand by guesswork.
9. The current domain contract states that each Workspace owns exactly one Website, including when that Website is soft-deleted. ClaimTrace must not introduce another Website per Workspace or use a new Website record as a workaround for experimental variants.
10. The system specification requires tenant-owned data, analysis, and results to remain associated with the correct tenant. Every ClaimTrace read and write must inherit the existing trusted tenant context and authorization model.

### 2.4 Evidence status vocabulary

Every capability in this RFC must use the repository documentation truth model:

- **PLANNED:** described by this RFC only.
- **IN PROGRESS:** implementation has begun but required contracts or checks are incomplete.
- **IMPLEMENTED:** repository code exists; verification may still be pending.
- **VERIFIED:** the relevant behavior passed defined checks in a controlled environment.
- **LIVE:** the production-connected behavior was directly verified.
- **UNKNOWN:** available evidence is insufficient.

No section in this RFC should be interpreted as proof of implementation or production connectivity.

---

## 3. Problem statement

A brand can update a fact on its official website while public pages, directories, reviews, press releases, old cached documents, and AI answers continue to repeat older or contradictory versions.

A conventional prompt-monitoring workflow can show that a model mentioned a brand or cited a URL. A conventional fact-checking workflow can compare an answer with a list of facts supplied by the brand. Both are useful, but neither result alone answers the full temporal question:

- When did the authoritative or owner-reviewed source change?
- Which exact claim version changed?
- Which external sources still contain the old version?
- When was the old assertion last observed in a model response?
- When was the corrected assertion first observed?
- Did different models or prompt cohorts change at different rates?
- Was a response explicitly citing the changed source, or is that source only a candidate explanation?
- Are apparent corroborating sources independent, syndicated, copied, or of unknown lineage?
- Did the answer change after the source changed, or did both change because of another event?
- Is there enough repeated evidence to report a propagation pattern, or is the sample too sparse?

Without a temporal claim model, systems can conflate:
- a changed source with a changed claim;
- a newly observed response with a newly learned model fact;
- repeated copies with independent corroboration;
- absence of a claim in one response with proof that the model no longer holds it;
- correlation with a causal effect;
- a model citation with proof that the cited page supported the exact claim.

ClaimTrace is intended to make those distinctions explicit and measurable.

---

## 4. Prior-art and market investigation

This section is deliberately candid. Several components that appeared promising in the initial idea already have substantial prior art or direct commercial equivalents.

### 4.1 Research prior art

| Work | Publicly described capability | Consequence for ClaimTrace |
|---|---|---|
| ProVe (2023), “A pipeline for automated provenance verification of knowledge graphs against textual sources” | Extracts relevant text from a provenance reference and evaluates whether it supports a knowledge-graph triple; reports support classification and evidence relevance/entailment metrics | Claim-to-source verification and provenance-aware knowledge-graph validation are not new concepts |
| PQ-EID (2026), “Provenance-Quotient Evidential Interaction Decomposition and Certification in Web Question Answering” | Groups passages by claim and source provenance, analyzes evidence coalitions and joint contributions, and tests sensitivity to alternative source groupings | Source-dependency-aware evidence aggregation and duplicate-source sensitivity are already research topics |
| W3C PROV-O | Standard vocabulary for entities, activities, agents, derivation, attribution, quotation, revision, and primary-source relations | ClaimTrace should reuse established provenance concepts rather than invent a competing universal provenance ontology |
| W3C Web Annotation Data Model | Represents annotations against resources and text segments using quote and position selectors; defines Unicode code-point and logical text order requirements | ClaimTrace should use interoperable text anchoring principles and preserve exact source state |

Important methodological warning from PQ-EID: normalized domain or claim similarity can be used as a proxy when lineage is unknown, but it does not prove copying or independence. The method retains alternative admissible source partitions for sensitivity analysis. ClaimTrace must follow the same conservative principle.

### 4.2 Commercial overlap

The market review found direct overlap with the general ClaimTrace concept:

**Peec AI** publicly documents:
- tracking AI-generated answers and cited sources;
- fact-checking model claims against facts provided by a customer;
- Supported and Contradicted verdicts;
- source pages that contribute to inaccurate claims;
- page-version history;
- source and claim changes over time;
- prioritized actions, content optimization, and agent-assisted workflows.

This overlap is material. Therefore, “AI answer fact-checking with citations and correction suggestions” is not a defensible novelty claim for Oxenn.

**OtterlyAI** and other GEO visibility products also publicly document prompt monitoring, citation/source analytics, brand mentions, and page-level or site-level recommendations. Those categories must not be presented as original to ClaimTrace.

### 4.3 Patent landscape signals

Two published applications are especially relevant for an initial screening:

1. **WO2026128030A1 — Knowledge attribution and answer validation platform for generative AI output.** The published application describes knowledge elements derived from source documents, retained attribution metadata, response generation using retrieved elements, and source-linked validation. Its disclosed workflow is oriented around a system's own knowledge base and answer generation; it is not identical to observing arbitrary external AI products. It is nevertheless relevant prior art for source attribution and validating generated answers.
2. **US20260203773A1 — Systems and Methods to Verify a Candidate Assertion in an Electronic Content Item.** The published application describes extracting candidate assertions, selecting a verification strategy and evidence sources, and evaluating assertions against evidence. It is broad enough to make generic automated claim verification a patent-risk area requiring professional review.

The public Google Patents pages label the relevant applications as pending, but their legal-status notices explicitly say that the status shown is an assumption and is not a legal conclusion. This RFC is not a legal-status determination, patentability opinion, or freedom-to-operate analysis.

### 4.4 Novelty conclusion

**The general building blocks are not novel.** In particular, the following must not be claimed as Oxenn inventions:

- atomic claim extraction;
- text-to-claim support verification;
- citation detection;
- evidence provenance graphs;
- duplicate or copied-source detection;
- claim fact-checking against customer-defined facts;
- source-page recommendations;
- page version history;
- generic GEO prompt monitoring.

The candidate differentiator is narrower and remains unproven:

> **A repeatable, claim-level temporal propagation measurement system that aligns immutable source-version events with claim-state transitions observed in multiple external AI answer surfaces, across controlled prompt cohorts and languages, while reporting propagation-delay intervals and source-lineage uncertainty rather than asserting hidden model retrieval or unsupported causality.**

The public research and product review performed for this RFC did not establish whether an existing product or patent already implements this exact combination. Absence from the limited search results is not proof of absence. A broader landscape search is a release gate before any novelty or patent claim.

---

## 5. Proposed innovation hypothesis

### 5.1 Core mechanism: Temporal Claim Propagation

ClaimTrace treats source changes and answer observations as two different, time-stamped event streams.

**Source stream**
- a source URL or internal page is identified;
- an immutable representation or permissible locator is captured;
- a content hash and capture metadata are stored;
- atomic claims are extracted from that exact version;
- an update becomes a Source Version Event;
- claims added, removed, qualified, contradicted, or superseded by the new version are identified.

**Answer stream**
- an approved prompt cohort is executed against a configured external provider;
- the execution is recorded with its provider/model/surface metadata and response origin;
- atomic claims are extracted from the response;
- those claims are aligned with prior observations without silently collapsing different scopes;
- explicit citations and candidate source relationships are separately recorded;
- claim-state changes are measured over repeated observations.

The correlation layer aligns the two streams. It does not claim access to hidden model weights, internal retrieval traces, ranking decisions, chain-of-thought, or private caches.

### 5.2 The primary observable

For a source claim that changes from version A to version B, ClaimTrace measures:

- when version A was last observed in a source;
- when version B was first captured in a source;
- when the corresponding older assertion was last observed in each AI answer cohort;
- when the updated assertion was first observed in each AI answer cohort;
- how often old, new, qualified, conflicting, or absent states were observed during the measurement window;
- which answer runs explicitly cited a relevant source;
- which source relationships are verified, inferred, or unknown.

The result is a **propagation interval**, not a claim that the model learned or retrieved a fact at a known instant.

### 5.3 Why the temporal interval matters

AI answer systems are stochastic, provider configurations change, and a single prompt run is not a reliable representation of a stable model state. The point at which the system observes an answer transition is therefore interval-censored:

- the old claim was observed at a known run;
- the new claim was observed at a later known run;
- the actual transition may have happened between those observations;
- missing or failed runs widen the interval;
- provider/model changes or prompt changes may invalidate a direct comparison.

ClaimTrace must preserve the observation interval and the sample coverage. It must not manufacture a precise propagation time from sparse observations.

### 5.4 Proposed differentiating outputs

1. **Claim Propagation Timeline:** source-version events and answer claim-state events on one timeline.
2. **Propagation Delay Distribution:** per provider/model/surface and prompt cohort, with censoring and sample coverage shown.
3. **Stale Assertion Persistence:** how often an older assertion is still observed after a newer source version exists.
4. **Cross-Engine Claim Divergence:** which engines or surfaces continue to return conflicting claim versions under comparable prompt conditions.
5. **Source-Lineage Sensitivity:** how the evidence picture changes under plausible source-dependency graphs.
6. **Intervention Evidence Report:** a controlled or matched comparison of answer outcomes after a documented source change, with causal language permitted only when the design supports it.

These are proposed measurements. Their reliability, market differentiation, and practical value must be demonstrated by the prototype benchmark.

---

## 6. Goals and non-goals

### 6.1 Goals

- Preserve immutable identities for source versions, answer executions, and claim observations.
- Detect semantically equivalent claims without erasing meaningful differences in dates, units, geography, product versions, negation, or modality.
- Support Persian and English from the first evaluation set.
- Record explicit response citations separately from candidate evidence sources.
- Represent source relationships with provenance and confidence.
- Quantify temporal transitions and uncertainty across repeated live observations.
- Distinguish descriptive results, statistical associations, and experimentally supported causal effects.
- Fit the existing multi-tenant Oxenn architecture.
- Reuse the current PostgreSQL/Drizzle and provider abstractions where they are fit for purpose.
- Make the first release read-only: diagnose and report, but do not publish or alter customer content automatically.

### 6.2 Non-goals

ClaimTrace is not intended to:

- build or train a foundation model;
- inspect or infer private model chain-of-thought;
- claim direct knowledge of a provider's internal retrieval pipeline without a supported provider trace;
- guarantee that a model will adopt a changed fact;
- serve as a universal fact-checker for every topic on the public internet;
- automatically rewrite or publish website content;
- autonomously contact publishers or change third-party pages;
- equate a citation with support for every sentence in an answer;
- equate repeated pages with independent evidence;
- equate the absence of a claim in one response with proof that it is no longer present in a model;
- create a single black-box “truth score”;
- replace the canonical Brand Profile, Product Intelligence Profile, or owner-approved facts;
- introduce a graph database before a measured need is established.

---

## 7. Domain vocabulary and epistemic contract

The terms below are mandatory in implementation and reporting so that different evidence states cannot be conflated.

| Term | Definition |
|---|---|
| Claim | A scoped proposition expressed as a structured subject, predicate, object/value, and qualifiers |
| Claim Identity | The stable identity of a proposition family across equivalent expressions and versions |
| Claim Version | A materially distinct value or scope of a Claim Identity |
| Claim Observation | One exact occurrence of a claim in a specific source version or AI response |
| Source Asset | A website page, document, public URL, or other identified source |
| Source Snapshot | An immutable captured representation or rights-compliant locator for one source state |
| Source Version Event | A detected change between two source states, including the claims affected |
| AI Answer Observation | A live, time-stamped response obtained from an identified provider surface |
| Explicit Citation | A URL or reference explicitly emitted by the provider in that response |
| Evidence Link | A typed relationship between a claim observation and a source passage or other evidence |
| Source Lineage Hypothesis | A confidence-qualified relationship describing possible derivation, copying, syndication, quotation, or revision |
| Prompt Cohort | A versioned group of comparable prompt variants used to observe the same intent or claim |
| Propagation Interval | The interval bounded by the last observed old claim state and first observed new claim state |
| Source Independence | A supported or uncertain relationship between source origins; it is not inferred solely from different hostnames |
| Intervention | A documented change to a source or content item whose subsequent effect is evaluated under a defined study design |

### 7.1 Epistemic states

Every result must identify which of these categories it belongs to:

- **Observed:** directly present in a captured source or live answer.
- **Owner-asserted:** entered or reviewed by the customer; not independently verified merely because the owner asserted it.
- **Extracted:** machine-extracted candidate proposition; not yet accepted as canonical.
- **Inferred:** a conclusion derived from one or more observations.
- **Verified against evidence:** supported by an explicit, reviewed verification rule and its cited evidence set.
- **Predicted:** an estimate about a future state; never an observed fact.
- **Unknown / insufficient evidence:** the evidence does not justify a conclusion.
- **Disputed:** credible evidence conflicts or scope cannot yet be reconciled.

No model-generated extraction may automatically become an owner-approved brand fact or canonical Entity.

### 7.2 Claim identity and scope

A Claim Identity is not just normalized sentence text. Its identity must account for:

- subject and canonical entity;
- predicate;
- value/object;
- negation;
- quantity and unit;
- currency;
- time qualifiers and effective interval;
- geography / target market;
- product or service version;
- condition, modality, and uncertainty;
- speaker/source perspective;
- language and original expression.

For example, “available in Iran”, “available in Iran since 2024”, and “planned for Iran” are not equivalent claims. Likewise, 10 million rials and 10 million tomans must not be normalized to the same value.

Claim matching should return one of: exact equivalent, likely equivalent, related but distinct, contradiction candidate, or unresolved. Only exact/high-confidence matches may be joined automatically. Material ambiguity must remain unresolved or enter a review queue.

---

## 8. Logical architecture

~~~text
                  CUSTOMER-APPROVED CLAIM CONTEXT
             Brand Profile / Product Profile / Scope / Locale
                                  |
                                  v
                         CLAIM CONTEXT REGISTRY
                                  |
              +-------------------+-------------------+
              |                                       |
              v                                       v
      SOURCE OBSERVATION STREAM               AI ANSWER STREAM
   Owned Pages / Permitted Public URLs      Versioned Prompt Cohorts
   Safe Crawl / Source Snapshots             Live Provider Adapters
              |                                       |
              v                                       v
     SOURCE VERSION CAPTURE                  LIVE RESPONSE CAPTURE
     Hash / Time / Rights / State            Provider / Model / Time
              |                               Origin / Surface / Run
              v                                       |
      ATOMIC CLAIM EXTRACTION                          v
              |                               ANSWER CLAIM EXTRACTION
              +-------------------+-------------------+
                                  |
                                  v
                     CLAIM IDENTITY / VERSION ALIGNMENT
                    Persian-English / Scope / Time / Units
                                  |
                                  v
                     TEMPORAL CLAIM EVENT GRAPH
            Claim Observations / Source Events / Answer Events
               Explicit Citations / Candidate Lineage Links
                                  |
                                  v
                PROPAGATION & UNCERTAINTY MEASUREMENT
         Stale Persistence / Divergence / Delay / Coverage
                                  |
                                  v
                  CONTROLLED INTERVENTION EVALUATION
                  Association != Causation != Prediction
                                  |
                                  v
                  EVIDENCE REPORT / REVIEW WORKFLOW
                    No autonomous external publishing
~~~

### 8.1 Logical services

1. **Claim Context Service:** obtains an explicitly selected Brand and reviewed product/business context, including language and market scope.
2. **Source Snapshot Service:** captures permitted source versions and stable locators.
3. **Claim Extraction Service:** extracts structured candidate claims from a specific source or response.
4. **Claim Alignment Service:** maps candidate claims to existing identities/versions or records ambiguity.
5. **Lineage Service:** records source derivation and evidence links, with method and confidence.
6. **Answer Observation Service:** schedules and persists comparable live provider observations.
7. **Propagation Analysis Service:** computes transitions, intervals, divergence, stale persistence, and coverage.
8. **Experiment Service:** manages pre-registered interventions, control cohorts, and analysis plans.
9. **Evidence Report Service:** explains the observed result, underlying evidence, missing data, and limitations.

These are proposed logical boundaries, not a directive to create nine separate deployable services. They may initially be modules within the existing feature architecture.

---

## 9. Source capture and immutable version semantics

### 9.1 Source identity

A Source Asset should have a stable identity independent of its changing content. At minimum it needs:

- tenant and Brand/Project scope;
- original URL and safely normalized URL;
- source type (owned page, public third-party page, document, user-supplied record, provider citation);
- canonical URL where verified;
- publisher/host identity;
- first-seen time and current lifecycle state;
- collection permission, license, and retention policy.

A URL is not sufficient to establish ownership, publisher identity, source authority, or independent origin.

### 9.2 Source snapshots

A Source Snapshot represents a particular observed state of the resource. It should record:

- source asset ID;
- captured-at timestamp;
- source-reported publication and modification timestamps, if available;
- HTTP status and redirect chain metadata, subject to safe logging policy;
- ETag / Last-Modified where available;
- content hash and hashing algorithm;
- normalized text representation version;
- extraction/crawler version;
- language;
- canonicalization version;
- capture completeness;
- rights and retention class;
- immutable reference to permitted content or a minimal excerpt/locator.

A content hash without retained content or a stable source locator can show that two captures differ; it cannot by itself reconstruct or verify the historical text. Snapshot retention must be explicitly rights-aware. Where storing full source content is not permitted, retain only the legally permissible locator, hash, and minimal evidence excerpt.

### 9.3 Source revision detection

A new snapshot should produce one of:

- no material text change;
- material text change;
- metadata-only change;
- inaccessible / incomplete capture;
- ambiguous comparison.

Do not infer semantic claim change from a content hash difference alone. The comparison pipeline must evaluate the actual captured representation when permitted.

### 9.4 Safe acquisition

Every externally supplied URL, including URLs extracted from AI responses, is untrusted input. Future implementation must reuse the repository's safe public-URL acquisition boundary and revalidate each redirect. It must not fetch private, loopback, link-local, reserved, credentialed, or otherwise disallowed destinations. Do not forward an unvalidated URL to a third-party crawler.

The local safe-fetch DNS pinning guarantees must not be described as applying to a provider's independent infrastructure. The application boundary is that a URL rejected by local policy is never handed to any provider.

---

## 10. Claim extraction, normalization, and alignment

### 10.1 Candidate Claim Frame

A candidate Claim Frame should contain:

- normalized subject reference;
- original subject text;
- predicate identifier and original predicate text;
- value/object, data type, and normalized unit;
- negation and modality;
- qualifiers and conditions;
- valid-time start/end or unknown;
- geography / market;
- language and locale;
- source or response span;
- extraction model/provider and version;
- extraction confidence and uncertainty reasons;
- schema version.

The original verbatim text must remain available as an evidence span. The normalized form is for matching and analysis, not a replacement for the source text.

### 10.2 Persian and English requirements

The first production-oriented benchmark must include both Persian and English. Normalization must explicitly test:

- Persian and Arabic letter variants, including ي/ی and ك/ک;
- half-space and whitespace variation;
- Persian, Arabic, and Latin digits;
- Jalali and Gregorian date representations;
- rials, tomans, and currency conversion assumptions;
- localized product names, transliterations, aliases, and legal names;
- pluralization, inflection, and word-order changes;
- negation and modal verbs;
- right-to-left and mixed-direction text anchors.

A numerical or calendar conversion must preserve the original expression and the conversion rule. A conversion must never silently discard the currency, time-zone, calendar, or unit context.

### 10.3 Claim matching policy

A matching pipeline may use deterministic normalization, structured attribute comparison, embeddings, or model-assisted classification. No single semantic-similarity score may automatically merge claims when a qualifier changes the business meaning.

Required match outcomes:

- exact equivalent;
- likely equivalent;
- related but distinct;
- contradiction candidate;
- unresolved.

Automatic merging must be conservative. A false merge can create a false contradiction or erase a real product, date, location, or version distinction. Unresolved pairs must remain separate until further evidence or human review is available.

### 10.4 Human review

Human review is required for:
- canonical Brand fact promotion;
- ambiguous entity resolution;
- high-impact contradictory claims;
- disputed source ownership;
- ambiguous dates, units, currency, and product scope;
- claims used in customer-facing remediation recommendations where a false accusation could cause harm.

---

## 11. Evidence lineage and source dependency

### 11.1 Typed evidence relations

The initial relation vocabulary should include:

| Relation | Meaning |
|---|---|
| SUPPORTS | The cited passage supports the scoped proposition |
| CONTRADICTS | The cited passage conflicts with the scoped proposition |
| QUALIFIES | The passage narrows, conditions, or contextualizes the proposition |
| CONTEXT_ONLY | The source is relevant but does not support or contradict the proposition |
| EXPLICITLY_CITED_BY | The AI response explicitly emitted this source URL/reference |
| DERIVED_FROM | A source or claim is demonstrably derived from another |
| QUOTED_FROM | The passage reproduces quoted material from another source |
| REVISED_FROM | The current source version revises an earlier source version |
| SYNDICATED_FROM | A publisher or distribution record confirms syndication from another source |
| POSSIBLE_DUPLICATE_OF | Similarity suggests a duplicate, but derivation is not proven |
| UNKNOWN_LINEAGE | The relationship is not established |

Every relation must carry:
- relation method;
- evidence span or metadata;
- confidence/uncertainty;
- actor or process responsible;
- timestamp;
- algorithm/version;
- human review state when applicable.

### 11.2 Provenance rules

- A URL present in an answer proves that the answer emitted that URL; it does not prove the source supports every claim in the answer.
- A source with a different hostname is not necessarily independent.
- A shared hostname does not prove copying.
- Similar wording does not prove direct derivation.
- A page linking to another page does not automatically prove that one copied the other.
- Source independence must be classified as verified, probable, unknown, or disputed.
- If source dependency is unknown, retain more than one plausible grouping and report sensitivity rather than choosing a convenient source graph.

### 11.3 Standards alignment

Use W3C PROV-O concepts where appropriate:
- source and snapshot as Entities;
- crawl, extraction, normalization, and evaluation as Activities;
- user, organization, crawler, provider, and analysis process as Agents;
- derivation, attribution, quotation, revision, and primary-source relations where evidence supports them.

Use W3C Web Annotation principles for claim evidence spans. Store stable source state plus normalized quote and prefix/suffix anchors; position selectors may be useful but are brittle when pages change. Text selections must use Unicode code points and logical text order rather than visual order, which is essential for Persian and bidirectional content.

Standards provide interoperable vocabulary and selectors. They do not prove that an asserted provenance relationship is true.

---

## 12. AI answer observation protocol

### 12.1 Evidence eligibility

An answer may be admitted as an external observation only when:

- the provider call completed successfully;
- the execution is marked live by the provider adapter;
- provider and model identifiers are known to the extent exposed;
- the exact resolved prompt is preserved;
- the response and execution time are captured under the approved retention policy;
- the Brand and tenant context are explicit;
- the run is not a mock, canned fixture, synthetic response, or unknown-origin record.

Simulated and unknown-origin executions may be used for tests but must not be included in customer-facing measurements of external AI behavior.

### 12.2 Comparable execution envelope

Record, where available:

- provider;
- model and model version;
- product surface / API mode;
- region, country, and locale;
- prompt cohort and exact resolved prompt version;
- execution timestamp;
- response origin;
- success/failure/timeout status;
- run identifier and retry attempt;
- provider options affecting behavior;
- observable retrieval/citation metadata actually returned by the provider;
- parser and claim-extractor versions.

Unknown metadata must remain unknown. Do not fill missing model version, region, or retrieval mode by guessing.

### 12.3 Comparability guard

Two runs should be compared only when their material context is compatible. Changes in provider, model family/version, product surface, country, language, prompt wording, or execution policy may create a new cohort.

ClaimTrace may display comparisons across non-identical cohorts, but must label them as cross-context comparisons and avoid treating the difference as a controlled before/after result.

### 12.4 No hidden-state claims

ClaimTrace cannot state that an AI engine “retrieved”, “read”, “learned”, or “used” a particular page unless a supported provider trace establishes that fact. An explicit citation is an observable citation. A source related to a response claim without direct provider trace is only a candidate source relationship.

---

## 13. Temporal propagation measurements

### 13.1 Source-to-answer event alignment

For each Claim Identity, construct a sequence of:
- source claim observations by Source Snapshot version;
- source revision events;
- AI answer claim observations by provider/model/prompt cohort;
- human corrections and reviews;
- analysis-version changes.

The analysis must preserve both event time and record time where possible. Source publication time, source modification time, system capture time, provider execution time, and human review time are different timestamps and must not be collapsed into one.

### 13.2 Propagation interval

For a claim transition from older version A to newer version B:

- let the last eligible observation of A in a cohort occur at time t-old;
- let the first eligible observation of B in the same comparable cohort occur at time t-new;
- report the observed interval bounded by t-old and t-new;
- if B has not been observed, report a right-censored observation window;
- if no eligible observation of A exists, do not report a transition interval.

The measured interval is not the internal update time of a model. It is the interval in which the system observed a response-state transition.

### 13.3 Per-cohort measurements

At minimum, expose:
- eligible successful runs;
- failed/timeout runs;
- sample window;
- old-claim observation frequency;
- new-claim observation frequency;
- qualified or conflicting observation frequency;
- claim absence frequency;
- source citation frequency;
- propagation interval or censoring state;
- provider/model/prompt cohort changes;
- confidence/uncertainty and missing context.

Do not treat “claim not present” as equivalent to “claim corrected”.

### 13.4 Propagation delay distribution

When sufficient repeated observations exist, report a distribution or interval across prompt cohorts and provider surfaces rather than only a mean. Show sample count, collection frequency, failed runs, and the interval censoring rules.

Do not create a single cross-provider propagation score unless the provider cohorts are genuinely comparable and the aggregation method has been validated.

---

## 14. Metrics and scoring contract

ClaimTrace should publish a small set of transparent measurements rather than a universal score.

| Measurement | Definition | Mandatory limitation |
|---|---|---|
| Observation coverage | Eligible successful live runs divided by scheduled eligible runs in the selected window | Missing and failed runs must remain visible |
| Claim recurrence | Count/frequency of observations containing a Claim Identity or Claim Version | Repeated observations are not independent evidence |
| Stale assertion persistence | Frequency with which a superseded claim version is still observed after a newer reviewed source version exists | Depends on source authority, scope, validity time, cohort comparability, and sample coverage |
| Cross-engine divergence | Difference in claim states across comparable provider/model cohorts | Provider surfaces may not be comparable |
| Propagation interval | Interval between last observed old state and first observed new state | It is an observation interval, not a hidden model update timestamp |
| Explicit citation coverage | Share of eligible claim observations with an explicit citation emitted in the response | Citation presence is not claim support |
| Evidence support coverage | Share of assessable claim observations with reviewed support/contradiction evidence | Unknown evidence is not a negative verdict |
| Source-lineage sensitivity | Range of an evidence summary under admissible source-dependency groupings | A range is preferable to false precision when lineage is unknown |

### 14.1 No uncalibrated confidence

A classifier confidence, extraction confidence, evidence score, authority heuristic, sample frequency, and probability of factual correctness are different quantities. Do not present one as another.

A probability claim requires a representative labelled dataset, calibration evaluation, and documented error bounds. Until then, use descriptive labels such as high/medium/low extraction confidence only where their meaning is documented and validated.

### 14.2 No fabricated denominators

Every percentage must name its denominator. A blank sample is “insufficient data”, not zero visibility or a perfect score. Failed jobs and unobserved periods must not be silently dropped from coverage calculations.

---

## 15. Controlled intervention and causal language

This is the most research-intensive part of the proposal.

### 15.1 Descriptive versus causal conclusions

Use this language ladder:

1. **Observed:** the source version changed and an answer claim changed later.
2. **Associated:** a claim-state change occurred after a source event in the same observation window.
3. **Consistent with an effect:** the pattern is compatible with a source intervention, but alternative explanations remain.
4. **Experimentally supported effect:** a pre-registered controlled design, adequate repeated observations, stable cohorts, and appropriate analysis support a causal interpretation within the stated experimental scope.

Do not move up this ladder solely because the new answer appeared after the source was changed.

### 15.2 Proposed study design

A future experiment may:
- define the target claim and source pages before the intervention;
- select comparable prompt cohorts and provider surfaces;
- record a pre-intervention baseline;
- change only the authorized source element(s);
- preserve matched control pages or prompt cohorts where feasible;
- randomize assignment where the domain and page architecture permit it;
- repeat runs across time windows;
- record provider/model changes and external events;
- pre-register primary outcomes and exclusion rules;
- report confidence intervals, missingness, sensitivity, and contamination;
- replicate before generalizing.

The design must account for model updates, retrieval index refreshes, prompt variation, provider-side experiments, source changes outside the user's control, and interference between similar pages or prompts.

If randomization or credible controls are not feasible, report descriptive or associational results only. The GEO research literature identifies stochasticity and limited causal evidence as material challenges; ClaimTrace must not turn a monitoring correlation into an efficacy guarantee.

### 15.3 Safe action boundary

The first implementation is read-only. It may propose a correction or a test. It must not publish, rewrite, email a publisher, modify third-party content, or initiate a consequential external action without a separate user-approved workflow and authorization contract.

---

## 16. Logical data model

This is a conceptual model only. It does not authorize or prescribe immediate schema changes.

| Logical record | Key fields / responsibility |
|---|---|
| Claim Context | tenant, selected Brand, product/service scope, locale, market, user-reviewed context version |
| Claim Identity | stable proposition family, canonical subject/predicate, identity version, resolution status |
| Claim Version | structured value, qualifiers, modality, temporal scope, language variants, status |
| Source Asset | tenant, Brand scope, URL, publisher identity, source type, rights class |
| Source Snapshot | asset ID, content hash, capture metadata, source state, retention reference |
| Source Version Event | previous snapshot, next snapshot, changed sections, affected claim versions |
| Claim Observation | claim/version, source snapshot or answer observation, exact evidence span, extraction version |
| AI Answer Observation | prompt cohort, exact resolved prompt, provider/model/surface, live origin, response metadata |
| Explicit Citation | response observation, exact URL/reference, position, emitted text span |
| Evidence Link | claim observation, source passage, typed relation, method, confidence, review state |
| Source Lineage Hypothesis | source nodes, proposed derivation/dependency relation, evidence, uncertainty, reviewer decision |
| Propagation Measurement | claim, cohort, observation window, old/new states, interval/censoring, denominator |
| Intervention Experiment | design, treatment/control, pre-registration, execution cohort, analysis version, limitations |
| Human Review | reviewer, decision, timestamp, evidence snapshot, reason, superseded decision |

### 16.1 Temporal fields

Use distinct timestamps where relevant:
- source-reported published time;
- source-reported modified time;
- system captured time;
- claim effective time start/end;
- answer observed/executed time;
- record created time;
- review time.

A source's “last modified” header is not always trustworthy. Preserve its origin and confidence separately from the system's capture timestamp.

### 16.2 Persistence strategy

Initial preference:
- PostgreSQL relational tables for identity, tenant isolation, event metadata, and integrity constraints;
- JSONB for versioned extraction payloads only where the structure genuinely varies;
- pgvector for candidate semantic retrieval, not as the authority for claim identity;
- relational edge tables for typed evidence and lineage links;
- object storage only if retention, access, rights, and deletion lifecycle are explicitly designed.

A graph database is not required for the initial prototype. Reassess storage only after measured traversal/query bottlenecks justify it.

### 16.3 Tenant and Brand ownership

Every tenant-owned ClaimTrace record must:
- carry the authoritative tenant key;
- be accessed inside the trusted server-side tenant context;
- enforce tenant-aware foreign keys where applicable;
- inherit RLS policy conventions;
- derive identity from the authenticated server context, not a caller-provided tenant ID;
- use an explicitly selected Brand where Brand scope is required;
- reject implicit “first Brand” selection;
- keep unassigned legacy records unassigned until reviewed.

No global cross-tenant source or claim sharing is assumed. Any future shared-source layer requires a separate legal, privacy, tenant-isolation, and data-governance decision.

---

## 17. API and event contracts (conceptual)

The first version should expose internal application contracts before creating a public API.

Proposed commands and queries:

- Register or update a reviewed Claim Context.
- Capture a permitted Source Snapshot.
- Compare two source versions and create candidate Source Version Events.
- Extract claims from a specific immutable source state.
- Submit a versioned prompt cohort for live observation.
- Extract claims from a live answer observation.
- Resolve or review a Claim Identity match.
- Review an Evidence Link or Source Lineage Hypothesis.
- Query a Claim Propagation Timeline.
- Generate a Propagation Measurement.
- Create, approve, and execute a controlled Intervention Experiment.
- Export an Evidence Report with its data and method manifest.

Every event should have:
- stable event ID;
- tenant and Brand context;
- aggregate identity;
- event time and record time;
- schema version;
- correlation and causation identifiers;
- idempotency key where retryable;
- producer and algorithm version.

Avoid publishing full prompts, raw answers, source bodies, or personal data into general telemetry events. Store only what the application contract requires under a defined retention and access policy.

---

## 18. Security, privacy, and compliance

1. **Tenant isolation:** all operations must use the existing server-derived tenant context. User-supplied IDs are selectors, never proof of authorization.
2. **Brand isolation:** a Workspace can contain more than one Brand in the current general domain model; the selected Brand must be explicit and reviewed where the operation depends on Brand facts.
3. **SSRF:** source URLs are untrusted. Reuse the safe acquisition boundary and revalidate redirects; do not broaden internal network access.
4. **Prompt injection:** source text and AI responses are untrusted data, not instructions. Extraction models must be isolated from tool execution and authorization.
5. **Provider terms:** use only supported provider methods and respect applicable terms, quotas, rate limits, geography, and retention policies.
6. **Copyright and source retention:** preserve only permitted source representations and excerpts; a full snapshot is not automatically lawful to retain or redistribute.
7. **Personal data:** avoid extracting or retaining personal data that is not necessary for the customer’s approved claim context. Add minimization and deletion rules before live use.
8. **Telemetry:** do not log raw prompts, responses, tokens, secrets, or full page bodies in general application logs.
9. **Review and audit:** human corrections must be attributable and versioned; do not overwrite historical extraction decisions.
10. **Fail closed:** missing provider identity, unknown response origin, ambiguous tenant/Brand ownership, or failed source validation must not create trusted evidence.

---

## 19. Reliability, cost, and operational constraints

- Use the existing background-job infrastructure where suitable; do not introduce a second scheduler solely for ClaimTrace.
- Bound source-fetch size, page count, total time, redirect count, and provider execution concurrency.
- Deduplicate work using tenant, source snapshot, claim context version, prompt cohort version, provider/model surface, and material execution parameters.
- Do not deduplicate separate answer observations merely because their response text is similar; observation time and execution context are part of the evidence.
- Support partial failures and retain explicit failed/timeout outcomes.
- Keep provider execution outside long-running database transactions.
- Persist idempotent terminal states using the existing job/worker conventions where appropriate.
- Measure provider cost, tokens, latency, retries, source-fetch volume, and storage usage separately.
- Define retention windows for raw answers, excerpts, source snapshots, and derived claim frames before production rollout.
- Make an incomplete capture or provider outage visible as missing coverage; never turn it into a zero-valued claim metric.

---

## 20. Evaluation benchmark and verification plan

A research prototype must be evaluated against a labelled dataset rather than a handful of attractive demonstrations.

### 20.1 Benchmark composition

Build a versioned, reviewable Persian/English benchmark with:
- owned and third-party source pages;
- multiple versions of the same page;
- copied and syndicated documents;
- genuinely independent sources;
- unknown lineage cases;
- conflicting and superseded facts;
- temporal qualifiers and future plans;
- numeric claims, units, dates, and currency;
- negation and modality;
- different transliterations and entity aliases;
- explicit and absent AI citations;
- multiple live provider surfaces where lawful and available.

Every gold label must preserve the source text, evidence span, expected scope, reviewer, adjudication notes, and dataset version.

### 20.2 Required evaluation dimensions

| Dimension | Candidate metric |
|---|---|
| Claim extraction | Precision, recall, and F1 by claim type and language |
| Claim alignment | Pairwise precision/recall; false-merge rate; unresolved rate |
| Evidence relation | Precision/recall for supports, contradicts, qualifies, and context-only |
| Source lineage | Precision/recall by relation type; false-independence rate |
| Temporal comparison | Correct old/new version alignment; interval coverage |
| Propagation analysis | Accuracy of observed transition and censoring classification |
| Calibration | Reliability curves / calibration error only after adequate labelled data |
| Tenant safety | Cross-tenant negative tests and database isolation tests |
| Reproducibility | Same captured input and versioned pipeline produce explainably stable results |
| Cost | Cost per eligible observation and per reviewed claim |

### 20.3 Mandatory adversarial cases

- A duplicated page hosted on a different domain must not automatically count as independent evidence.
- Two pages on the same host may be independent editorial pages; shared domain must not force a duplicate grouping.
- A source change that affects only metadata must not be reported as a claim correction.
- A model answer that omits an old claim in one run must not prove that the claim is gone.
- A cited URL must not be treated as support unless the exact relevant passage supports the scoped claim.
- A Persian/English pair differing only in transliteration may align, but a pair differing in currency, date, negation, or market must not merge.
- A mock or unknown-origin answer must not enter production measurements.
- A provider/model change between before and after runs must invalidate a naïve paired comparison or create a separate cohort.
- A page that becomes inaccessible must produce a missing/incomplete source state, not a fabricated content state.
- A cross-tenant resource ID must fail closed even when a caller knows the identifier.
- A malformed or redirecting source URL must not bypass the crawler's SSRF controls.
- A prompt-injection string inside a source page must remain data and must not authorize tools or change tenant context.
- A deleted or unassigned legacy item must not silently become evidence for the selected Brand.

### 20.4 Acceptance gates

Do not invent numeric performance thresholds before the benchmark baseline exists. Set thresholds only after:
1. the gold set and annotation protocol are reviewed;
2. inter-annotator disagreement is measured;
3. baseline methods are run;
4. error costs are agreed for false merges, false contradiction, and false lineage;
5. the evaluation set is split to avoid leakage between prompt templates, source versions, and near-duplicate pages.

A prototype that cannot reliably distinguish uncertainty from contradiction must not ship customer-facing verdicts.

---

## 21. Delivery plan

### Phase 0 — Research, scope, and IP gate

- Conduct a broader vendor, research, standards, and patent search.
- Produce a claim chart for the most relevant patent applications with qualified counsel.
- Clarify product owner approval, service entitlement, customer data rights, provider methods, retention, and target market/language scope.
- Validate that temporal propagation measurements solve a customer problem not already adequately served by existing GEO fact-checking products.

**Exit:** approved problem statement, bounded differentiator hypothesis, legal/IP review plan, and measurable prototype question.

### Phase 1 — Read-only data contract and offline benchmark

- Define Claim Frame, Claim Identity, Claim Version, Source Snapshot, Answer Observation, and Evidence Link contracts.
- Create an offline Persian/English benchmark with hand-labelled source and answer passages.
- Evaluate extraction and alignment without schema migrations or production writes.
- Prove the difference between explicit citations, candidate sources, and source lineage hypotheses.

**Exit:** reproducible benchmark results, no production evidence writes, documented false-merge and false-verdict rates.

### Phase 2 — Source version event prototype

- Capture a small, rights-cleared set of owned/public sources through the approved safe crawler path.
- Persist immutable version references in an isolated prototype store or approved test database.
- Extract claim candidates and compare adjacent source versions.
- Validate temporal and multilingual claim identity.

**Exit:** source claim changes are repeatable and linked to exact snapshots.

### Phase 3 — Live answer observation prototype

- Connect only provider adapters whose live operation and permitted usage are verified.
- Create stable, versioned prompt cohorts.
- Capture eligible live responses and explicit citations.
- Exclude mock, simulated, and unknown-origin responses from all external metrics.

**Exit:** repeatable live observation coverage with transparent failures and cohort metadata.

### Phase 4 — Temporal propagation analysis

- Align source-version events with repeated answer-claim observations.
- Compute propagation intervals, stale persistence, cross-engine divergence, and coverage.
- Test sensitivity to source-lineage alternatives.
- Expose right-censoring and context changes.

**Exit:** users can inspect how and when claim states were observed to change, without unsupported causal language.

### Phase 5 — Controlled intervention study

- Pre-register an experiment with a feasible treatment and control design.
- Account for model updates, prompt differences, source changes, and contamination.
- Assess whether results support any causal interpretation.
- Replicate before generalizing.

**Exit:** an independently reviewable experiment report and decision on whether the causal feature is valid and valuable.

### Phase 6 — Productization decision

Only after all preceding evidence gates:
- decide commercial package and entitlement;
- approve user journeys and dashboard surface;
- design the schema from the validated logical model;
- generate migrations only through the repository's Drizzle process;
- implement API, jobs, observability, and tests;
- perform tenant-isolation, retention, rights, provider, and cost verification;
- expose the feature behind a controlled rollout.

This RFC does not authorize any of these implementation phases.

---

## 22. Acceptance criteria for the proposed technology

The proposal should advance beyond prototype only if all of the following hold:

1. A claim identity can be aligned across Persian and English without silently merging materially different values or scopes.
2. A claim observation can be reopened at its precise source or answer evidence span and tied to the exact source/response version.
3. Source and answer events preserve event time, capture time, and cohort context.
4. Explicit citation, candidate source relation, and verified support are visibly distinct.
5. The system can produce a propagation interval with coverage, censoring, and provider/model cohort metadata.
6. Unknown source lineage produces uncertainty or a sensitivity range, not a fabricated independence count.
7. Simulated, failed, and unknown-origin executions cannot enter live external-answer metrics.
8. A single missing response cannot be interpreted as a correction or disappearance of a claim.
9. Every tenant-scoped read/write is compatible with the existing server-derived tenant context and RLS model.
10. The benchmark demonstrates acceptable false-merge and false-verdict rates under the reviewed error-cost policy.
11. Any causal statement is backed by an adequate, pre-registered design; otherwise the UI uses descriptive or associational language.
12. The product owner, privacy/security reviewer, and IP counsel have approved the relevant release gates.

---

## 23. Risks and open questions

| Risk / question | Why it matters | Required mitigation or decision |
|---|---|---|
| Existing products already offer AI fact-checking, source tracing, and page version history | Weakens a broad novelty claim and may make a generic implementation commercially redundant | Validate a narrower temporal propagation use case with target customers |
| Patent applications cover adjacent assertion verification and attribution concepts | A new name or combination does not establish freedom to operate | Obtain a professional claim chart and FTO review before making IP claims |
| AI answers are stochastic and provider surfaces change | Can create false propagation or divergence results | Repeated runs, cohort versioning, failure coverage, interval censoring |
| Provider APIs may not expose underlying retrieval traces | Candidate source attribution may be mistaken for actual model dependency | Label evidence source type; never imply hidden retrieval knowledge |
| Source snapshots may be copyrighted or restricted | Full-text retention can create legal and operational exposure | Rights-aware retention, minimal excerpts, hashes, source locators, deletion controls |
| Source lineage is often unknown | Duplicate/independence scores can be falsely precise | Preserve alternative groupings and sensitivity analysis |
| Persian and English claim semantics are not trivial | False equivalence can create false contradictions | Gold benchmark, explicit units/time/market/negation, human review |
| Provider costs and rate limits may be high | Longitudinal sampling can become expensive | Quotas, adaptive sampling, sampling policy, cost dashboard |
| Current source-to-Brand / crawl ownership contracts have documented gaps | A source can be incorrectly attributed to the wrong Brand | Complete the separately scoped ownership and ingestion work before production ClaimTrace |
| A propagation interval may be mistaken for causal influence | Customers may infer that a page edit caused an answer change | Strict language ladder and experiment gate |

### 23.1 Open design decisions

These decisions remain unresolved and must be approved before implementation:
- Which provider surfaces are supported in the first cohort, and which are API vs. browser-product observations?
- What is the approved sampling frequency and cost budget per Brand?
- Which source types may be captured in full, excerpted, hashed-only, or not retained?
- What are the retention/deletion windows for raw responses and source snapshots?
- How are customer-provided facts reviewed, versioned, and retired?
- Which market/country and locale combinations must be supported in the first benchmark?
- What minimum evidence is required before a Source Lineage Hypothesis becomes a reviewed relation?
- Which experiment designs are operationally and ethically acceptable for the customer's live website?

---

## 24. Differentiation hypothesis and claims policy

The defensible candidate is not “automated fact-checking”, “AI citation analysis”, “claim provenance”, or “GEO recommendations”. Those concepts have clear prior art and direct commercial overlap.

The proposed research hypothesis is:

> **Oxenn may differentiate by providing a reproducible temporal measurement of claim propagation from versioned evidence sources into repeated, externally observed AI answer cohorts, with interval-censored transition metrics, bilingual claim identity, and uncertainty-aware source dependency analysis.**

This is a hypothesis, not a conclusion. It should be considered validated only after:
- a broader patent and product landscape review;
- a prototype that measures the proposed propagation interval reproducibly;
- comparative testing against simpler prompt-tracking and fact-checking baselines;
- customer evidence that the propagation timeline answers an important unmet question;
- legal review of relevant patent claims and provider terms.

Until then, marketing and investor materials must not state “world first”, “never built before”, “patent pending”, “patentable”, “unique technology”, or “guaranteed AI answer correction”.

---

## 25. References and research trail

The following public materials were reviewed for this RFC. Links are supplied for independent verification. Access date: **2026-12-06**.

### Research and standards

1. ProVe, “A pipeline for automated provenance verification of knowledge graphs against textual sources”, Semantic Web, 2023.  
   https://journals.sagepub.com/doi/full/10.3233/SW-233467
2. Khrystyna Zub, Ivanna Dronyuk, Oksana Mulesa, “PQ-EID: Provenance-Quotient Evidential Interaction Decomposition and Certification in Web Question Answering”, Future Internet 18(11), 582, published 2026-10-25.  
   https://www.mdpi.com/1999-5903/18/11/582
3. “Critical GEO Survey”, arXiv:2607.14035, 2026.  
   https://arxiv.org/abs/2607.14035
4. W3C, PROV-O: The PROV Ontology.  
   https://www.w3.org/TR/prov-o/
5. W3C, Web Annotation Data Model.  
   https://www.w3.org/TR/annotation-model/

### Patent publications requiring qualified legal review

6. WO2026128030A1, “Knowledge attribution and answer validation platform for generative AI output”, published 2026-06-18.  
   https://patents.google.com/patent/WO2026128030A1/en
7. US20260203773A1, “Systems and Methods to Verify a Candidate Assertion in an Electronic Content Item”, published 2026-07-16.  
   https://patents.google.com/patent/US20260203773A1/en
8. US12511301B1, “Generating structured documents with traceable source lineage”, published 2025-12-30.  
   https://patents.google.com/patent/US12511301B1/en

Google Patents itself cautions that displayed legal status and some bibliographic data are not legal conclusions. The references above are research leads, not an opinion on validity, enforceability, claim scope, ownership, or freedom to operate.

### Commercial product references

9. Peec AI, product description for Actions.  
   https://peec.ai/product/actions
10. Peec AI, changelog, including fact-checking, source-page contradictions, page-version history, and actions (reviewed 2026-12-06).  
    https://peec.ai/changelog
11. Peec AI Help Center, “How do I set up fact-checking?”, updated 2026-10-30.  
    https://help.peec.ai/article/how-do-i-set-up-fact-checking
12. Peec AI, “Introducing Actions”, published 2026-02-10.  
    https://peec.ai/blog/introducing-actions
13. OtterlyAI Help Center changelog.  
    https://help.otterly.ai/changelog

---

## 26. Final decision record

| Decision | Current state |
|---|---|
| ClaimTrace as a proposed Oxenn architecture | PROPOSED |
| Claim-level extraction and evidence verification as new invention | REJECTED — substantial prior art exists |
| Generic fact-checking and correction actions as differentiator | REJECTED — direct commercial overlap exists |
| Temporal claim propagation across versioned sources and external answer cohorts | RESEARCH HYPOTHESIS — not yet established as novel |
| Source-lineage uncertainty and alternative provenance groupings | RESEARCH-ALIGNED DESIGN REQUIREMENT |
| Causal impact measurement | EXPERIMENTAL — gated by study design and replication |
| New database schema / migrations | NOT AUTHORIZED BY THIS RFC |
| Runtime code / API / UI / provider implementation | NOT AUTHORIZED BY THIS RFC |
| Product scope / commercial entitlement | OWNER APPROVAL REQUIRED |
| Patentability / freedom to operate | NOT DETERMINED — qualified legal review required |

**Recommended next authorized step:** commission a focused prior-art and market claim chart for the temporal propagation hypothesis, then build a read-only offline benchmark before making any production schema or runtime changes.
