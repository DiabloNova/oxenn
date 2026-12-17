# AI Prompt Intelligence Architecture

This document specifies the technical design, state transitions, variable rendering, and competitor position analysis implemented by the **AI Prompt Intelligence Layer** (Task 5.1).

---

## 1. Core Architecture & Alignment

The Prompt Intelligence Layer extends Task 5.0 (AI Visibility Core) to provide persistent, multi-tenant isolated prompt parameterization, execution, cron-scheduling, and side-by-side model comparison.

The data pipeline operates as follows:
```
Prompt Library -> Parameterized Template -> Resolved Prompt -> Prompt Execution -> Model Execution -> Position & Citation Extractor -> Evidence Snapshot
```

---

## 2. Variables and Templating Contract

Prompts support curly brace parameters: `Who are the best {service} providers in {location}?`.
- **Resolution Safety:** If any variable value is missing or left empty, and no default value exists, the system throws a strict `Validation Error` at runtime.
- **Historical Immutability:** Resolved prompt texts used during execution are persisted as **immutable snapshots** inside `prompt_executions`. This guarantees that future template edits do not corrupt historical execution records.

---

## 3. Scheduled Auditing Invariants

- **Scheduler Mapping:** Scheduled audits map onto the system's underlying transactional queue, executing under active `TenantContextManager` bounds.
- **Unique Execution Identity:** Scheduled executions are enforced with a unique deterministic database constraint on `(prompt_id, prompt_version, scheduled_for)` to guarantee zero duplicate scheduled runs under distributed workers.

---

## 4. Execution State Machine

A prompt execution transitions through defined states:
```
[queued] -> [running] -> [succeeded] / [failed] / [timed_out] / [cancelled]
```

- **Transitions Enforcement:** Illegal state transitions (e.g., trying to run an execution that is already marked `succeeded`) are rejected with `Illegal State Transition` errors.

---

## 5. Brand & Competitor Position Observations

The system extracts conversational positioning and layouts semantically without guessing:
- **`ranked`:** Position parsed when numerical ranking (1-based index) is identified in lists.
- **`recommended`:** Position parsed when recommendation, prose preference, or table highlights are detected.
- **`mentioned`:** Position parsed when a prose/paragraph mention is found.
- **`not_present`:** Mapped when the brand/competitor is entirely absent.
- **`unknown`:** Mapped when analysis is aborted or cannot determine presence.

Every position observation persists its exact matching quote as evidence, preserving full auditable tracebacks.

## 6. Supported provider/model boundary (2026-12-17)

- The customer-facing Prompt Intelligence execution path currently supports only the configured Google Gemini adapters: gemini-3.8-flash (stable) and gemini-3.1-pro-preview (preview).
- The exact selected model is passed to the Gemini adapter and the returned provider/model/version is persisted with the execution. A requested model must not be silently mapped to a different provider or simulator.
- MockEngine and OpenAI catalog entries are inactive. Unsupported or inactive model names are rejected before execution persistence.
- Provider credentials are resolved before a queued execution is written. Missing GOOGLE_AI_API_KEY fails the request without leaving a queued/running record.
- A simulated provider response, if explicitly used in a non-production test/development context, must retain responseOrigin=simulated and must not trigger citation evidence discovery as if it were a live observation.
- The current two-model comparison is a Gemini 3.8 Flash stable versus Gemini 3.1 Pro preview comparison. It is not a cross-provider comparison and must not be described as one.
## 7. Citation discovery evidence boundary (2026-12-17)

- Prompt execution text may contain hallucinated or malformed URLs. URL extraction from free-form text must not create citation sources or occurrences.
- CitationIntelligenceService accepts only structured provider grounding sources supplied separately from the response text. If the provider supplies no grounding metadata, citation discovery returns an empty result and does not persist source occurrences.
- The current Gemini text adapter does not expose grounding metadata. Therefore current Gemini Prompt Intelligence runs do not create citation occurrences, even when a response happens to contain a URL.

