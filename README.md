# Awaaz-e-Awam | آوازِ عوام

**Roman Urdu civic complaint management platform — Greenwich University, Karachi, Pakistan.**

**Live website:** [Awaaz-e-Awam](https://awaaz-e-awam.pages.dev/)

Awaaz-e-Awam (Awaz e Awam / آوازِ عوام) helps citizens report municipal service issues in their own words, classify Roman Urdu complaints, route them for departmental review, and track progress. It is an academic project developed for Greenwich University, not an official government complaint service.

The public citizen portal supports English and Urdu interfaces and covers civic issues involving water, sanitation, electricity, roads, gas and building control.

## Application

- Citizen portal: complaint intake, tracking, bilingual interface and account management.
- Department portals: complaint routing, head-of-department workflows, officer assignments and field evidence.
- Administration: staff access management and classifier diagnostics.
- Roman Urdu complaint classification: frozen model artifacts, contextual routing and review logic.

## Technology

React, TypeScript, Vite, Tailwind CSS, Supabase (authentication, PostgreSQL and Edge Functions), and Cloudflare Pages (production hosting). Python tooling supports classifier research and evaluation.

## Local development

Use Node.js 24 and npm. Clone the repository, install locked dependencies and configure a local `.env.local` using `.env.example`. A live backend requires the approved Supabase project and its public client configuration; never put a service-role key in a Vite environment variable.

```sh
git clone https://github.com/Fahadali9932/awaaz-e-awaam.git
cd awaaz-e-awaam
npm ci
npm run dev
```

## Verification

```sh
npm test
npm run lint
npm run build
```

The recovery verification workflow also checks the preserved classifier artifact hashes and screens selected secret patterns. Automated verification is not a substitute for live role-based security and deployment testing.

## Repository layout

| Path | Purpose |
| --- | --- |
| `src/` | Application, portals, classifier integration and frontend tests |
| `public/` | Static assets |
| `supabase/` | Migrations, Edge Functions and database tests |
| `ml/`, `data/`, `tools/` | Classifier research, artifacts and evaluation tooling |
| `scripts/`, `tests/` | Development and verification utilities |
| `docs/` | Selected architecture, security and ML reference documentation |
| `.github/workflows/` | Automated verification |

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Development conventions](docs/DEVELOPMENT.md)
- [ML reference documentation](docs/ml/)
- [Historical development and QA archive](docs/QA_ARCHIVE.md)

## Public release

The public citizen homepage is deployed at [https://awaaz-e-awam.pages.dev/](https://awaaz-e-awam.pages.dev/). The production release includes build-time homepage pre-rendering, canonical metadata and a public sitemap. Citizen account, complaint submission and tracking pages, and staff portals are excluded from the public sitemap and carry indexing restrictions. A successful local build alone does not deploy or provision a backend.

Search engines control crawling, indexing and ranking independently.
