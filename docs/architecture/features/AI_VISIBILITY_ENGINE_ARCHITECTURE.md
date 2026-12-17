# AI Visibility Engine Architecture

This document specifies the technical architecture, domain models, and scoring equations of the production-grade **AI Visibility Audit Engine** (Task 5.0).

---

## 1. Core Distinctions

A key architectural design principle is the strict separation of conversational retrieval indicators. We explicitly differentiate between these five concepts:

1. **Mention:** The simple lexical presence of a brand's name, localized spellings, or aliases within the text block.
2. **Entity Recognition:** Mapped confidence that the conversational AI recognizes the brand as the intended entity in its semantic graph, as opposed to an ambiguous similar-named company or competitor.
3. **Citation:** Structured links, anchors, or URLs referencing the brand's domain or authoritative third-party source publications validating the response claim.
4. **Answer Inclusion:** Mapped indicator determining whether the brand is presented as a meaningful candidate solution answering the user's buyer intent, rather than a passive or passing reference.
5. **Visibility:** The overall composite weight representing how prominent, preferred, or recommended the brand appears within the generative interface.

---

## 2. AI Visibility Domain Model

The domain models are defined in `src/features/ai-intelligence/domain/types/index.ts` and mapped to PostgreSQL tables via `database/schema/ai-visibility-audit.ts`.

### AI Visibility Audit (`AIVisibilityAudit`)
- Represents a single historical run assessing a specific brand.
- Statuses: `PENDING`, `RUNNING`, `ANALYZING`, `COMPLETED`, `FAILED`.
- Tracks overall score, granular dimension metrics, and prompt coverage.

### Audit Prompt (`AuditPrompt`)
- Represents an explicit prompt submitted to the provider.
- Tracks prompt text, buying intent/category, response text, execution latency, and granular parsed analysis results with context evidence.

---

## 3. Provider Abstraction

The domain layer depends on the `IAIVisibilityProvider` interface rather than a direct concrete SDK:
- **`MockAIVisibilityProvider`:** Deterministic test/development simulator only. It must be selected explicitly and is rejected when NODE_ENV=production. It is never a customer evidence source.
- **`GeminiAIVisibilityProvider`:** Integrates with the existing Google Gemini LLM client. The current customer-facing GEO path requires GOOGLE_AI_API_KEY and supports Gemini 3.8 Flash (stable) and Gemini 3.1 Pro (preview) through explicit model selection. No ChatGPT or Perplexity adapter is currently available.

---

## 4. Scoring Formula and Weights

The composite AI Visibility Score is calculated deterministically across 6 core weighted factors:

$$S = (V \times 0.20) + (M \times 0.15) + (E \times 0.15) + (C \times 0.15) + (A \times 0.15) + (I \times 0.20)$$

Where:
- $V$: **Answer Visibility Score** (20% weight) - maps levels: `recommended_preferred` = 100, `prominently_included` = 85, `directly_mentioned` = 65, `indirectly_referenced` = 35, `not_mentioned` = 0.
- $M$: **Brand Mention Score** (15% weight) - maps occurrences: 0 count = 0, 1 count = 60, 2+ count = 100.
- $E$: **Entity Recognition Score** (15% weight) - maps statuses: `strongly_associated` = 100, `correctly_recognized` = 85, `ambiguously_recognized` = 45, `not_recognized` = 0.
- $C$: **Citation Presence Score** (15% weight) - maps occurrences: 0 count = 0, 1 count = 70, 2+ count = 100.
- $A$: **Source Authority Score** (15% weight) - average of resolved citation authority scores. If all citations are `"unknown"`, we redistribute this weight to Citation Presence to prevent unfair penalty.
- $I$: **Answer Inclusion Score** (20% weight) - maps levels: `recommended_preferred` = 100, `prominently_included` = 85, `included` = 65, `mentioned_but_not_included` = 30, `absent` = 0.

### Unknown and Insufficient Data Semantics
If citation authority is missing, it is stored strictly as `"unknown"` (separate from 0 authority), indicating insufficient third-party data rather than low authority.

---

## 5. Audit Lifecycle

```
[PENDING] -> [RUNNING] -> [ANALYZING] -> [COMPLETED] / [FAILED]
```

- **Partial Failure Support:** Failed prompt errors and successful observations are persisted independently. The aggregate score is withheld (null/unknown) unless at least four of the seven controlled prompts succeed. Zero successful prompts produces FAILED; one to three successful prompts complete collection but remain insufficient for an aggregate score. A missing score is never represented as zero.

## 6. Production execution and provenance contract (2026-12-17)

- Provider resolution and credential checks happen before audit/prompt rows are created. An unavailable live provider must not leave a customer audit stuck in PENDING, RUNNING, or ANALYZING.
- Each successful AuditPrompt stores provider, model, provider version, response origin (live/simulated), execution timestamp, latency, and provider reproducibility metadata inside its analysis JSON.
- The audit and analyzer versions are 2.0.0 for this contract. Legacy v1 audits are not shown as verified customer observations.
- The current GEO dashboard restores the latest persisted v2 audit for the selected tenant-owned brand. It does not execute an audit as a page-read side effect.
- The aggregate index is a summary of the controlled Gemini sample set, not market share, a guaranteed ranking, or proof of visibility across every generative engine. The UI must disclose sample coverage and provider scope.
- Mock provider output is not allowed in production, including fallback behavior when credentials are missing. Missing credentials produce an explicit unavailable error before persistence.
## 7. Citation and authority evidence boundary (2026-12-17)

- A URL appearing in free-form model text is an **unverified model-emitted reference**, not a citation occurrence. It is retained separately for inspection and is not counted as a grounded citation.
- Citation presence is observable only when the provider returns structured grounding-source metadata. The current Gemini text adapter does not return grounding metadata, so citation presence is NOT_OBSERVED for its current runs.
- Publisher authority is a separate dimension and remains UNKNOWN until an independent, approved authority resolver is connected. A missing authority measurement is not a score of zero.
- GEO aggregate scoring excludes citation/authority dimensions that were not observed and redistributes their weights across observed dimensions. The UI must disclose this behavior.

## 8. Calibration and transport limitations

The current v2 index is a rule-based diagnostic, not a statistically calibrated probability. Confidence values and category heuristics must not be marketed as calibrated probabilities. Before commercial use, validate the scoring contract against a human-reviewed bilingual dataset, measure inter-rater agreement, publish the sampling protocol, and evaluate drift across provider/model versions.

The current adapter uses the repository's existing AI SDK generateText path. Google's current Gemini documentation identifies the Interactions API as the default integration direction and GenerateContent as legacy. A transport migration is a required follow-up after SDK compatibility is verified and the package lockfile can be regenerated and tested.
