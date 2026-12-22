# OXENN

**OXENN is an integrated, multi-tenant platform powered by AI infrastructure. It helps Iranian businesses identify and understand the target markets for their products and services more intelligently, and introduce their brands to relevant audiences with less time and cost.**

[نسخه فارسی](./README.md) · [Official website](https://oxenn.ir) · [GitHub repository](https://github.com/DiabloNova/oxenn)

## About OXENN

OXENN brings the tools businesses need into one centralized dashboard, making market understanding, digital presence assessment, and brand discoverability workflows more connected and manageable. Its core digital visibility services cover three areas:

- **SEO — Search Engine Optimization:** Assessing and improving how easily a brand's website and content can be discovered through traditional search.
- **AEO — Answer Engine Optimization:** Structuring and improving brand content so it can provide clearer, more useful answers to user questions.
- **GEO — Generative Engine Optimization:** Assessing and improving how a brand is represented, mentioned, and cited in generative AI-powered search and answer experiences.

Businesses can access OXENN services through monthly subscriptions and integrated packages, or select SEO, AEO, and GEO services independently according to their needs. Purchasing an individual service does not require subscribing to the entire suite.

## ERA: OXENN's Internal AI Agent

**ERA** is OXENN's internal intelligent agent, designed around the **SRCS** architecture. ERA is being developed to coordinate intelligent workflows within the platform, support a more cost-conscious experience, and improve operational efficiency—particularly for the needs and conditions of Iranian businesses.

ERA is part of OXENN's intelligence infrastructure. It does not replace access controls, deterministic validation, business rules, or human approval for sensitive actions.

## Value Proposition

- **One centralized dashboard:** Connected access to SEO, AEO, and GEO tools and reporting.
- **Multi-tenant architecture:** A platform foundation for multiple businesses and organizations, with separated workspaces and data.
- **Flexible service selection:** Integrated packages or independently selected services.
- **AI-powered infrastructure:** AI-assisted analysis and an internal intelligent agent to support market understanding and decision-making.
- **Focus on the Iranian market:** Attention to Persian-language needs, local market context, and the requirements of Iranian businesses.

## Service Model

OXENN supports two complementary ways to access its services:

1. **Monthly integrated subscriptions:** Access to a collection of services and tools according to the features and limits of the selected plan.
2. **Independent services:** Purchase and use one or more specific services without being required to subscribe to the full suite.

Pricing, usage limits, and feature availability are subject to OXENN's published plans and commercial terms.

## Technology Stack

Based on the repository's current configuration:

- **Framework:** Next.js 16 (App Router)
- **UI:** React 19 and Tailwind CSS
- **Language:** TypeScript (Strict Mode)
- **Package manager:** pnpm
- **Runtime:** Node.js 22 or later
- **Database:** PostgreSQL, Drizzle ORM, and pgvector

## Development Setup

Prerequisites: Node.js 22 or later and Corepack.

```bash
corepack enable pnpm
pnpm install
cp .env.example .env
pnpm env:check dev
pnpm dev
```

Configure the required values in `.env` for your development environment. Never commit credentials, secrets, or access keys to the repository.

## Main Commands

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the development server |
| `pnpm build` | Generate documentation data and build the production application |
| `pnpm lint` | Run ESLint |
| `pnpm typecheck` | Run the TypeScript checks |
| `pnpm test` | Run the automated test suite |
| `pnpm test:acquisition` | Run data-acquisition module tests |
| `pnpm db:generate` | Generate Drizzle migrations |
| `pnpm db:migrate` | Apply database migrations |

Read [AGENTS.md](./AGENTS.md) for repository engineering rules and maintenance requirements.

## Repository Structure

- `src/app/`: Application routes, pages, and endpoints
- `src/components/`: User-interface components
- `src/features/`: Product capabilities and domains
- `src/services/`: Service logic and integrations
- `database/`: Database schema and migrations
- `tests/`: Automated tests
- `docs/`: Product, architecture, and engineering documentation

## Documentation

The following documents are useful starting points:

- [OXENN Product Architecture](./docs/architecture/OXENN_PRODUCT_ARCHITECTURE.md)
- [MVP Product Specification](./docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md)
- [Positioning and Commercial Narrative](./docs/business/strategy/01-positioning-and-narrative.fa.md)
- [Documentation portal](./docs/)

## Status and Claim Boundaries

This repository contains the application implementation, architecture documentation, and capabilities that are still under development. A capability appearing in documentation or the user interface does not, by itself, prove that it is complete, enabled in production, or publicly available. Operational status must be assessed against the implementation and tests for that specific capability.

---

© OXENN
