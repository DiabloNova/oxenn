# OXENN Technology Evolution Assessment

**Assessment date:** 2026-12-15  
**Branch:** `docs/ai-evolution-architecture-assessment`  
**Repository:** `DiabloNova/oxenn`  
**Baseline:** `main` at `8517bae5e5cd2a67ace3109a388b2204d64120c7`  
**Companion repository:** `DiabloNova/oxenn_components` at `8290e2bd1826c336a7a6dbd5164a92fd9f6eb15b`  
**Assessment phase:** Phase 1 — read-only architecture and implementation reconnaissance

> This is an evidence-based assessment of the checked-in repository state at the baseline above. It is not a claim about the currently deployed production environment. No application source, dependency, schema, migration, test, CI, or deployment file was changed as part of this phase.

---

## 1. Executive assessment

OXENN already has meaningful foundations for an AI-native product: a TypeScript/Next.js application, Vercel AI SDK integration, a Google provider, PostgreSQL with pgvector, tenant-aware request boundaries, Zod validation, an AI intelligence domain, an event/worker direction, and a product architecture that explicitly separates model reasoning from deterministic validation, decisions, approvals, and external execution.

However, the **implemented AI runtime is materially behind the target architecture**. Current model execution is predominantly Gemini-specific; embedding generation has two divergent paths; an AI visibility audit invoked through the normal server action defaults to a deterministic mock provider; the AI provider administration code is not yet a trustworthy live runtime registry; and the visible Agent area is a RAG chat surface rather than a durable, tool-using agent system.

The most urgent risk is not lack of a fashionable agent framework. It is **trustworthy execution and data provenance**: the platform must always know whether an output came from a live provider, a simulation, a mock, a replay, or a failed attempt, and it must prevent incompatible embeddings or simulated model responses from entering real customer measurements.

### Overall readiness

| Area | Assessment | Evidence-based interpretation |
|---|---|---|
| Product and target architecture | Good foundation | The newer product architecture defines replaceable AI adapters, evidence validation, human approval, and controlled execution. |
| Provider portability | Low | Main runtime path is directly coupled to Google Gemini and a narrow model union. |
| Embedding lifecycle | High risk | Ingestion and retrieval use separate implementations and different fallback behavior. |
| AI measurement integrity | High risk | The default AI visibility audit path selects a mock provider and does not persist provider/simulation provenance in the audit prompt contract. |
| Agent capability | Early | The Agent page is a RAG chat; the Skills page is a placeholder. |
| Durable orchestration | Incomplete for agents | Inngest is wired, but the scheduled-monitoring function is a placeholder; the custom in-memory queue is explicitly a local simulation. |
| Security and tenancy foundations | Promising | Server routes use authenticated identity and tenant context; the product architecture also requires prompt-injection defenses and approval gates. |
| Evaluation and observability | Partial | Token/trace tracking primitives exist, but the inspected tracker stores events and metrics in process-local arrays. |
| UI component system | Separate and useful | `oxenn_components` is a private UI showcase/library, not an AI runtime. Its future role should remain UI contracts and agent-operable controls. |

These ratings are qualitative architecture assessments, not measured production service levels.

---

## 2. Scope, evidence, and limitations

### Repositories examined

1. **`DiabloNova/oxenn`** — product application, AI services, domain/application layers, API routes, persistence and background-processing code, architecture documents, tests, package manifest, and CI workflow.
2. **`DiabloNova/oxenn_components`** — component-library structure, package manifest, README, generated component-registry model, and CI workflow.

### Principal evidence inspected

- `README.md`, `AGENTS.md`, `BLUEPRINT.md`, `SPEC.md`
- `docs/architecture/OXENN_PRODUCT_ARCHITECTURE.md`
- `docs/architecture/features/FUTURE_EVOLUTION.md`
- `docs/architecture/features/AI_PIPELINE_ARCHITECTURE.md`
- `docs/architecture/features/AI_VISIBILITY_ENGINE_ARCHITECTURE.md`
- `docs/architecture/features/AI_PROMPT_INTELLIGENCE_ARCHITECTURE.md`
- `docs/architecture/features/AI_CITATION_INTELLIGENCE_ARCHITECTURE.md`
- `docs/architecture/features/DEPENDENCY_INJECTION.md`, `SERVICE_BOUNDARIES.md`, and `OBSERVABILITY_AND_GOVERNANCE.md`
- `package.json`, `src/config/ai.ts`
- `src/services/ai/llm-client.ts`, `ai-visibility-provider.ts`, `embed-client.ts`, `query-embedding.ts`, `graph-extraction.ts`, `sentiment-analysis.ts`, and `resource-limits.ts`
- `src/services/ingestion/document-ingestion.ts`, `src/services/rag/query-service.ts`, `context-retrieval.ts`, and `knowledge-graph/vector-store.ts`
- `src/features/ai-intelligence/services/ai-visibility-audit-engine.ts` and its domain types
- `src/app/actions/ai-visibility-audit.ts`, `src/app/api/v1/rag/query/route.ts`, and `src/app/api/v1/analytics/llm/route.ts`
- `src/app/[locale]/dashboard/agent/page.tsx` and `agent/skills/page.tsx`
- `src/features/admin/ai-management/index.ts`, `src/features/admin/infrastructure/mock-db.ts`, and the AI provider repository implementation in `src/features/admin/infrastructure/persistence/postgres/index.ts`
- `src/lib/inngest/functions.ts`, `src/app/api/inngest/route.ts`, and `src/services/jobs/queue.ts` / `executor.ts`
- `src/services/observability/tracker.ts`, relevant AI and RAG tests, the embedding table definition, and the CI workflow
- Companion `oxenn_components/README.md`, `package.json`, `next.config.ts`, `tsconfig.json`, and `.github/workflows/ci.yml`

### Evidence labels

- **Verified fact:** directly visible in inspected source or configuration.
- **Assessment:** an engineering interpretation of those facts.
- **Not verified:** requires runtime, production, deployment, or broader call-site evidence unavailable in this read-only repository review.

### Limitations

This phase did not connect to production databases, deployed environments, provider dashboards, secrets, or external monitoring backends. Commands and test suites were not run in a local checkout. Findings are therefore limited to the inspected branch contents and test intent; they do not prove the state of production deployments or every possible runtime caller.

---

## 3. Prioritized findings

### AIE-01 — The normal AI visibility audit action defaults to simulated output

**Priority:** P1 — customer-facing measurement integrity  
**Status:** Confirmed in the inspected call path

**Evidence**

- `src/app/actions/ai-visibility-audit.ts` calls `engine.executeAudit(tenantId, brandId, userId)` without a provider selection.
- `AIVisibilityAuditEngine.executeAudit(..., providerType?)` passes that optional value to `AIVisibilityProviderRegistry.getProvider(providerType)`.
- `AIVisibilityProviderRegistry.getProvider` chooses Gemini only when the caller explicitly requests `"gemini"` and the Google credential exists. Otherwise it returns `MockAIVisibilityProvider`.
- The audit engine then analyzes and persists the resulting response text as part of a completed audit.
- The persisted `AuditPrompt` contract contains response text, status, latency, and analysis, but has no mandatory provider ID, model ID/version, execution mode, or simulation provenance field.
- The existing audit test explicitly requests `"mock"`; it does not establish that the normal server action runs a live provider.

**Impact**

The standard user-facing audit path can produce a completed score from deterministic, canned mock text instead of a live generative engine observation. The audit record does not carry enough provenance to make this distinction reliably visible downstream. This can undermine the accuracy of customer-facing AI visibility scores and historical comparisons.

**Recommended direction**

1. Make execution mode an explicit, persisted part of every run: `LIVE`, `MOCK`, `SYNTHETIC`, or `REPLAY` (with a deliberate definition for each).
2. In production, require an explicit live provider selection for a real measurement. Do not silently substitute synthetic output when a live provider is unavailable.
3. Persist provider, model, model version, provider response/request identifier where available, timestamp, prompt version, and execution mode with each observation.
4. Ensure simulated runs are clearly labelled and excluded from production measurement aggregates unless a user explicitly chooses a separate simulation view.
5. Add a regression test for the normal server action and for the provider-unavailable failure path.

### AIE-02 — Ingestion and retrieval use divergent embedding paths

**Priority:** P1 — semantic retrieval correctness  
**Status:** Confirmed in the inspected code

**Evidence**

- Document ingestion in `src/services/ingestion/document-ingestion.ts` calls `generateEmbedding` from `src/services/ai/embed-client.ts`.
- RAG queries in `src/services/rag/query-service.ts` call `embedQuery` from `src/services/ai/query-embedding.ts`.
- Both use Google’s `text-embedding-004` and assume 768 dimensions, but instantiate/configure the provider separately and implement different deterministic mock-vector algorithms.
- `embed-client.ts` catches a live embedding error and silently returns a mock embedding, including outside test mode.
- `query-embedding.ts` does not use the same catch-and-mock behavior: a configured-provider request failure propagates.
- `database/schema/kg.ts` defines `document_embeddings.embedding` as `VECTOR(768)`; this checks vector length, not semantic compatibility or model identity.

**Impact**

A temporary embedding-provider failure during ingestion can persist synthetic vectors alongside real vectors. Subsequent queries may use the live embedding model, or a different mock algorithm, while the database accepts vectors because their dimensions match. Similarity scores can then become meaningless without an obvious dimension error. A model change can create the same class of issue even when both vectors are live and have equal dimensions.

**Recommended direction**

1. Introduce one canonical embedding adapter used by both ingestion and query paths.
2. Treat provider failure as an explicit failed/degraded operation; never persist a mock vector in a live index by implicit fallback.
3. Store embedding model/provider/version, dimensions, normalization/configuration, and index generation as versioned metadata.
4. Define an explicit re-embedding and index-migration strategy before changing embedding models.
5. Prevent queries from comparing vectors generated under incompatible embedding contracts; use separate namespaces/index generations during migration.
6. Add tests for provider failure, model mismatch, dimension mismatch, and mixed-index prevention.

### AIE-03 — Core model execution is tied to a single provider and old fixed model identifiers

**Priority:** P1 — technology adaptability  
**Status:** Confirmed for the primary application LLM path

**Evidence**

- `src/config/ai.ts` fixes the default and complex models to `gemini-1.5-flash` and `gemini-1.5-pro`.
- `GenerateOptions.model` in `src/services/ai/llm-client.ts` is a two-value Gemini-only union.
- `GeminiLLMClient` constructs the provider directly from `GOOGLE_AI_API_KEY`; `getLLMClient` returns this client or a mock.
- Graph extraction and sentiment analysis depend on the same Gemini-specific client and exported Gemini model instance.
- The main `package.json` includes `ai` and `@ai-sdk/google`, but no OpenAI, Anthropic, MCP, LangChain, or LangGraph runtime package at this baseline.
- The newer product architecture calls for an OXENN-owned provider/runtime adapter and says external framework types must not leak into domain contracts.

**Impact**

New models, providers, multimodal capabilities, structured output modes, tool calling, or local runtimes cannot be adopted simply by configuration. They would require changes across model selection and provider-specific call sites. Provider choice and model choice are also mixed into application-level code rather than selected against task capabilities and policy.

**Recommended direction**

1. Put a stable OXENN-owned runtime interface between application services and AI SDK/provider implementations.
2. Separate provider identity from model identity and from task capability. A task should request capabilities such as structured output, image input, audio input, streaming, tool calling, or embeddings—not a provider-specific class.
3. Add a versioned capability catalogue and policy-based routing/fallback layer.
4. Keep model/provider SDK types inside adapters. Domain/application services should depend only on OXENN contracts.
5. Treat model deprecations, context windows, rate limits, output modes, and provider-specific behavior as catalogue/configuration data with compatibility tests.
6. Do not select LangChain, LangGraph, a vendor Agent SDK, or another orchestration framework as the product architecture. Evaluate implementations behind the OXENN-owned boundary against representative tasks.

### AIE-04 — Provider administration is not yet a live runtime registry or verified failover system

**Priority:** P1/P2 — operational control-plane integrity  
**Status:** Confirmed for inspected implementations; production usage not verified

**Evidence**

- `src/features/admin/ai-management/index.ts` uses `AdminMockDatabase` and calculates provider health from stored flags and static average-latency values. Its failover method changes in-memory active flags; it does not perform a provider health probe or change the model chosen by `getLLMClient`.
- `AdminMockDatabase` seeds OpenAI and Anthropic entries in memory, but that does not make them usable model adapters.
- `PostgresAIProviderConfigurationRepository` issues SQL statements but reads and returns records from a static in-process `Map`; for example, `findById` executes a SELECT and then looks up the static map instead of mapping the SELECT result.
- The primary runtime selector in `src/services/ai/llm-client.ts` does not consult the admin provider registry.

**Impact**

A control-panel representation of providers, their apparent health, or a simulated failover can be mistaken for real connectivity and operational routing. Provider configuration, runtime behavior, and health status are not demonstrated to share one authoritative source of truth.

**Recommended direction**

1. Define one authoritative provider/model configuration contract and a single runtime registry.
2. Separate configuration state, measured health, and routing eligibility; never derive live health from static flags or configured average latency.
3. Implement bounded health probes and circuit-breaker/fallback policies with auditable transitions.
4. Make the administrative view read actual runtime telemetry and configuration state.
5. Clearly label mock/demo provider records and prevent them from appearing as live production status.
6. Verify persistence behavior against actual SQL results before relying on the PostgreSQL repository as the source of truth.

### AIE-05 — The visible Agent area is not yet an agent execution platform

**Priority:** P2 — product capability gap  
**Status:** Confirmed for the visible entry points

**Evidence**

- `src/app/[locale]/dashboard/agent/page.tsx` renders `BrandIntelligenceChat`.
- `BrandIntelligenceChat` posts a question to the RAG query API and displays the returned answer and retrieved sources.
- `src/app/[locale]/dashboard/agent/skills/page.tsx` renders an `OwnerDefinedPage` with a single “Skills” section; no skill catalogue or runtime is connected.
- The inspected main package and AI service tree do not expose a tool broker, MCP server/client boundary, agent loop, durable agent session, or policy-enforced tool execution path.

**Impact**

The current UI provides conversational retrieval, not the broader autonomous workflow capability implied by an agent platform. Adding a chat model or an MCP dependency alone would not create safe multi-step agents.

**Recommended direction**

Build this capability only after the model/runtime and provenance foundations are in place. The target architecture should include:
- an OXENN-owned task/reasoning orchestrator and explicit state machine;
- bounded context construction with source/evidence references;
- a typed tool broker with per-tool schemas, scopes, quotas, and audit events;
- an approval/policy gate for consequential actions;
- durable run/session state, cancellation, retries, idempotency, and recovery;
- result verification and outcome measurement.

MCP should be an interoperability transport for approved tools, not an authority boundary or a replacement for OXENN authorization.

### AIE-06 — Durable background infrastructure is not yet wired for autonomous AI workflows

**Priority:** P2 — reliability prerequisite  
**Status:** Confirmed for inspected worker entry points

**Evidence**

- Inngest is installed and exposed through `src/app/api/inngest/route.ts`.
- `src/lib/inngest/functions.ts` contains a hello-world function, a scheduled-monitoring placeholder, and free-audit rate-limit cleanup; the monitoring function only logs a placeholder message.
- `src/services/jobs/queue.ts` explicitly describes `InMemoryJobQueue` as a local execution simulation. Its enqueue callback removes a job from its in-memory list but does not invoke the supplied executor.
- `JobExecutionManager` implements handler registration and retries, but the inspected queue is not the durable dispatch mechanism for it.

**Impact**

A long-running agent cannot rely on process memory or an unconnected queue for durable progress, crash recovery, or exactly-once business effects.

**Recommended direction**

Use a durable workflow/queue boundary for agent runs, with persisted state, idempotency keys, lease/timeout policy, bounded retries, cancellation, compensation where needed, and tenant-scoped authorization re-established at every worker boundary. Evaluate the existing Inngest integration and other workflow options before introducing another system.

### AIE-07 — Retrieved RAG content is placed directly into the model prompt without an explicit trust boundary in the inspected query path

**Priority:** P2 — security and answer-integrity review  
**Status:** A gap in the inspected path; broader defenses not fully verified

**Evidence**

- `src/services/rag/query-service.ts` places retrieved chunk text directly into a prompt under a `Context:` heading and instructs the model to answer only from that context.
- The inspected query path does not show a separate untrusted-content boundary, prompt-injection classification, instruction/data separation, or deterministic enforcement of the “only context” instruction.
- The newer product architecture explicitly requires prompt-injection defense and strict separation of untrusted retrieved content from instructions.

**Impact**

Retrieved documents can contain instructions or adversarial content that the model may interpret as instructions. A natural-language system prompt is useful guidance but is not a deterministic security boundary.

**Recommended direction**

Treat all retrieved/customer-supplied content as untrusted data; use explicit content framing and provenance; keep tool instructions and system policy structurally separate; restrict tool access through a broker independent of model output; test direct and indirect prompt-injection cases. Do not claim that prompt wording alone prevents injection.

### AIE-08 — The LLM analytics endpoint generates simulated competitor-model answers and percentages

**Priority:** P2 — metric semantics and customer expectations  
**Status:** Confirmed in the endpoint contract

**Evidence**

- `src/app/api/v1/analytics/llm/route.ts` asks the configured LLM to “simulate” how ChatGPT or Claude would answer, then asks it to generate share-of-voice percentages and insights.
- The response shape names the answer field `simulatedResponse`, which is a useful disclosure, but the outer response does not carry a mandatory run-level execution-mode/provenance contract.
- The endpoint uses the same configured `getLLMClient` rather than independently querying the compared systems.

**Impact**

This can be useful as an exploratory simulation, but it is not direct measurement of how the named external engines answered. Generated share-of-voice percentages must not be presented or aggregated as observed market or platform measurements.

**Recommended direction**

Keep simulation as a separately labelled product mode. For measured visibility, execute the tracked prompt against each target provider/platform through an explicit connector, preserve raw response and evidence, and calculate metrics from those observations. Add data semantics to the response schema so clients cannot confuse simulated and observed output.

### AIE-09 — AI observability primitives are process-local and do not yet establish a full evaluation loop

**Priority:** P2 — quality and operations  
**Status:** Confirmed for the inspected tracker; broader exporters not verified

**Evidence**

- `src/services/observability/tracker.ts` keeps events and metrics in static in-process arrays.
- It records token usage metadata and warning-threshold events, but the inspected implementation does not persist or export these arrays to a durable, centralized telemetry store.
- The newer product architecture requires monitoring of model quality, provenance integrity, contract validity, unsupported claims, uncertainty, recommendations, and verified outcomes—not just token counts and latency.

**Impact**

Process-local telemetry is not sufficient evidence for cross-instance history, production alerting, model comparisons, or durable evaluation results.

**Recommended direction**

Define a versioned AI trace/evaluation contract that records (without logging sensitive prompt or response content by default) provider/model/version, capability/task, execution mode, latency, token usage, error class, retries, evidence references, contract-validation outcomes, safety interventions, human feedback, and verified downstream outcomes. Export through a replaceable telemetry adapter and keep security/data-retention controls explicit.

### AIE-10 — Architecture documentation contains older provider-specific guidance that conflicts with the newer target boundary

**Priority:** P2 — architectural governance  
**Status:** Confirmed documentation inconsistency

**Evidence**

- The newer `docs/architecture/OXENN_PRODUCT_ARCHITECTURE.md` requires OXENN-owned provider/runtime adapters, capability boundaries, deterministic validation, controlled execution, and conditional evaluation of frameworks.
- The older `docs/architecture/features/FUTURE_EVOLUTION.md` describes direct provider SDK usage as an implementation example.
- `docs/architecture/features/AI_PIPELINE_ARCHITECTURE.md` specifies Google Gemini as the required production provider.
- The current implementation is also Gemini-specific, while the newer product architecture states that provider/framework details must remain behind an OXENN-owned boundary.

**Impact**

Future contributors and coding agents can follow different architectural instructions depending on which document they find first. This increases the chance of adding more direct provider-specific paths and deepening lock-in.

**Recommended direction**

Establish the newer product architecture as the authoritative target, explicitly mark superseded guidance, and update older documents only after a deliberate architecture decision. Do not silently treat target-state documents as proof that implementation already complies.

---

## 4. Positive foundations to preserve

The assessment is not a recommendation to replace the application or rewrite the AI stack. Several foundations should be preserved:

1. **Tenant boundaries:** the RAG API resolves the user and tenant from the server-side authorization boundary, then executes under `TenantContextManager`.
2. **Input constraints:** AI request boundaries use Zod schemas and explicit size/limit constraints in `resource-limits.ts`.
3. **Vector persistence:** PostgreSQL/pgvector and a tenant-keyed embedding table provide a viable base for evidence retrieval, subject to a proper embedding version contract.
4. **AI domain separation:** the AI-intelligence domain, service, repository, and application layers provide places to anchor stable contracts.
5. **Existing AI SDK usage:** the Vercel AI SDK is already present; the main task is to place it behind an OXENN boundary, not necessarily replace it.
6. **Evidence-oriented product architecture:** the newer product architecture already requires source provenance, contract validation, explicit uncertainty, human approvals, and execution verification.
7. **Component separation:** the component repository is independent of model/runtime dependencies. This is a healthy separation that should remain.

---

## 5. Target architecture recommended for the next phases

The target should be an **OXENN-owned AI capability platform**, not an application coupled to one vendor or one agent framework.

### 5.1 Capability-oriented model gateway

Application services should request a task capability and policy, for example:

- text generation;
- structured extraction;
- reasoning/analysis;
- text embeddings;
- image understanding;
- audio transcription or generation;
- streaming;
- tool calling;
- constrained JSON/schema output.

A routing policy should select an eligible provider/model based on task quality, capability support, context limits, reliability, latency, data policy, and operational constraints. Provider SDKs belong inside adapters. Model identifiers and capabilities must be versioned and testable.

### 5.2 One canonical embedding subsystem

Ingestion, query, evaluation, and re-indexing must use one contract. Every persisted vector needs an identifiable model/version/dimension contract and an index generation. A model upgrade must be a managed data migration, not an incidental configuration edit.

### 5.3 Agent orchestration independent of the model vendor

The application should own task state, workflow transitions, context assembly, permissions, approvals, durable execution, and verification. A framework such as LangChain/LangGraph, a vendor-specific agent SDK, or an alternative may help implement parts of the runtime, but it must remain replaceable and must not own business state or authorization.

### 5.4 Tool interoperability with a policy-enforced broker

Expose product capabilities through typed internal tools and, where useful, MCP. Every tool needs a stable schema, permission scope, tenant context, rate/usage limits, idempotency semantics, audit record, timeout, and error contract. A model’s decision to call a tool is never authorization to execute it.

### 5.5 Evidence and prompt-injection boundary

Keep retrieved material, user input, tool output, and system policy distinguishable. Carry source identity and provenance through model input and output. Validate generated artifacts deterministically before they can become facts, recommendations, or executable actions.

### 5.6 Evaluation and safe model evolution

Before changing a provider/model or prompt policy:
- replay a versioned Persian and English evaluation set;
- compare structured-output validity, evidence attribution, factuality, unsupported claims, refusal/safety behavior, latency, reliability, and cost;
- run shadow/canary comparisons where appropriate;
- preserve rollback capability;
- record the exact model and prompt versions used for every result.

Evaluation should include realistic OXENN workflows, not only generic benchmark scores.

### 5.7 Durable agent operations

Agent runs need durable sessions and step state, resumability, cancellation, deadline handling, idempotent tool effects, bounded retries, compensation where applicable, audit logs, and tenant isolation on every worker execution. Human approval remains mandatory for consequential external actions unless a separately governed policy explicitly allows a narrow operation.

### 5.8 Agent-operable interface layer

Keep `oxenn_components` focused on reusable UI. Make controls accessible, semantically labelled, deterministic, and described by versioned component contracts. The application—not the visual component library—should own model calls, policy, permissions, and orchestration.

---

## 6. Recommended sequence after Phase 1

This is a proposed order, not authorization to implement the work in this assessment branch.

| Next phase | Objective | Why this order |
|---|---|---|
| **Phase 2 — Architecture alignment** | Resolve conflicting documents and approve the canonical AI runtime, provider, embedding, agent, and security contracts. | Prevents building on contradictory assumptions. |
| **Phase 3 — Measurement integrity** | Correct LIVE/MOCK/SYNTHETIC provenance and establish fail-closed production behavior for measurements and embeddings. | Protects customer trust and existing data. |
| **Phase 4 — Provider/model abstraction** | Introduce one OXENN-owned runtime boundary and capability catalogue behind which existing Gemini behavior can initially remain. | Creates portability without a risky rewrite. |
| **Phase 5 — Evaluation and telemetry** | Add model/prompt evaluation, versioned traces, shadow comparison, and rollback gates. | Makes fast model evolution measurable and safe. |
| **Phase 6 — Durable agent foundation** | Add durable orchestrated runs, tool broker, policy enforcement, approvals, and recovery. | Enables real agent capabilities safely. |
| **Phase 7 — Interoperability and multimodality** | Add MCP and selected multimodal capabilities through stable adapters and explicit product use cases. | Avoids protocol/framework adoption without a business purpose. |
| **Phase 8 — Component contract evolution** | Version agent-operable component metadata and publish/consume a stable UI package contract where appropriate. | Keeps presentation reusable and separate from AI execution. |

---

## 7. Decisions required before implementation

1. Confirm the newer product architecture as the authoritative target and decide how to supersede the older Gemini-only and direct-SDK guidance.
2. Decide whether the initial OXENN runtime boundary will wrap the existing Vercel AI SDK first, while keeping the underlying provider replaceable.
3. Approve an explicit policy that synthetic output and mock embeddings can never silently enter a live customer measurement/index.
4. Decide which capabilities are actual first-class agent use cases in OXENN, and which actions must always require human approval.
5. Confirm whether the component repository is intended to remain a private showcase, become a published versioned package, or serve both roles.

---

## 8. Phase 1 completion record

- **Repository baselines:** inspected and recorded above.
- **Working scope:** read-only source, architecture, dependency, test-intent, and CI inspection.
- **Branches:** created in both repositories as `docs/ai-evolution-architecture-assessment`.
- **Files changed:** this assessment document only in `oxenn`; a companion UI-library assessment is recorded in `oxenn_components`.
- **Application source changes:** none.
- **Dependency changes:** none.
- **Database schema or migration changes:** none.
- **Test execution:** not run in this remote, read-only assessment.
- **Production/deployment verification:** not available in this phase.
- **Status:** **Phase 1 assessment completed; runtime implementation remains unchanged.**

The next implementation stage should begin only after the architecture and measurement-integrity decisions above are reviewed and separately authorized.
