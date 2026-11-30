# Awaaz-e-Awam

An academic civic complaint intake, classification and resolution platform developed for Greenwich University, Karachi, Pakistan. The application is an academic project, not an official government complaint service.

## Application

- Citizen portal: complaint intake, tracking, bilingual interface and account management.
- Department portals: complaint routing, head-of-department workflows, officer assignments and field evidence.
- Administration: staff access management and classifier diagnostics.
- Roman Urdu complaint classification: frozen model artifacts, contextual routing and review logic.

## Technology

React, TypeScript, Vite, Tailwind CSS, Supabase (authentication, PostgreSQL and Edge Functions), and Cloudflare Workers static assets. Python tooling supports classifier research and evaluation.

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

Deployment must be configured separately. The recovered hosting configuration intentionally disables indexing pending a public-release review. No live deployment or backend provisioning is implied by a successful build.
