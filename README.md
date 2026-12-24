<div align="center">

<img src="public/favicon.svg" alt="Awaaz-e-Awam emblem" width="92" height="92">

# Awaaz-e-Awam · آوازِ عوام

**Your voice. A clearer path to civic action.**

An AI-assisted civic complaint management platform that helps citizens report public-service problems in Roman Urdu, Urdu or English and follow their progress.

[![Live website](https://img.shields.io/badge/Explore-Awaaz--e--Awam-681822?style=for-the-badge&labelColor=141414)](https://awaaz-e-awam.pages.dev/)
[![Academic project](https://img.shields.io/badge/Greenwich%20University-Capstone-F7F6F3?style=for-the-badge&labelColor=681822)](https://awaaz-e-awam.pages.dev/about)

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white&labelColor=141414)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare-Pages-F38020?logo=cloudflare&logoColor=white)](https://pages.cloudflare.com/)

[Overview](#overview) · [Features](#features) · [How it works](#how-it-works) · [AI classifier](#ai-classifier) · [Tech stack](#tech-stack) · [Getting started](#getting-started) · [Roadmap](#roadmap) · [Team](#team)

</div>

---

## Overview

Reporting a broken road, a water leak, a dangerous electrical fault or an overflowing waste site can be confusing when citizens do not know which department is responsible. Many people describe these problems naturally in Roman Urdu rather than formal English.

Awaaz-e-Awam brings complaint submission, language-aware classification, departmental workflows and citizen tracking into one connected system. It was developed as an academic software engineering capstone at **Greenwich University, Karachi, Pakistan**, with Karachi's civic-service categories as its initial focus.

**Explore the website:** [awaaz-e-awam.pages.dev](https://awaaz-e-awam.pages.dev/)

> [!IMPORTANT]
> Awaaz-e-Awam is an independent student project, not an official government complaint channel or a guarantee that a municipal authority will repair a reported issue. The named departments represent categories within the academic system; official departmental integration would require separate arrangements.

## Features

| Citizens | Department heads | Field officers | Administrators |
| --- | --- | --- | --- |
| Report issues in Roman Urdu, Urdu or English | Review routed cases and correct assignments | View assigned field tasks | Manage staff-access requests |
| Add an incident photograph and GPS location | Assign officers and set deadlines | Record work progress and location evidence | Manage authorized access and roles |
| Submit as a guest or through an account | Review completion evidence | Submit completion evidence | Review unclassified complaints |
| Track a guest complaint using a private 24-digit number | Monitor deadlines and reported delays | Respond to returned work | Access classifier and routing diagnostics |
| View progress, original complaint and eligible overdue reports | Verify or return work for further action | Work within assigned department permissions | Oversee operational review queues |

### Designed for local communities

- **Bilingual experience:** English and Urdu interfaces, including right-to-left typography and localized tracking statuses.
- **Language-aware intake:** Roman Urdu spelling variation, contextual expressions, Urdu script and English complaint text are supported by the classification pipeline.
- **Transparent tracking:** Citizens see confirmed department assignments, timestamps and actual progress milestones rather than inferred completion.
- **Private guest tracking:** The receipt contains a private tracking number that can be used without an account; keep it confidential.
- **Evidence-based workflow:** Officers submit location and photographic work evidence; completion requires the relevant review and verification steps.
- **Privacy-conscious design:** Citizen contact information, incident coordinates and public-facing complaint text are treated separately, supported by access controls and redaction logic.

### Six civic-service categories

| Department category | Types of reported issues |
| --- | --- |
| Karachi Metropolitan Corporation (KMC / DMCs) | Roads, potholes, streetlights and municipal infrastructure |
| Karachi Water & Sewerage Corporation (KW&SC) | Water supply, leaks, sewerage and drainage |
| K-Electric | Distribution infrastructure, damaged poles and electrical hazards |
| Sui Southern Gas Company (SSGC) | Gas supply, low pressure and pipeline concerns |
| Sindh Solid Waste Management Board (SSWMB) | Garbage accumulation and waste collection |
| Sindh Building Control Authority (SBCA) | Unsafe construction and building-control concerns |

These categories describe the project's routing taxonomy, not official service coverage or partnership.

## How it works

```mermaid
flowchart TD
    A[Citizen describes issue and adds evidence] --> B[Validate intake and classify complaint]
    B --> C{Confident and safe to route?}
    C -->|No| D[Human review queue]
    C -->|Yes| E[Confirmed department assignment]
    D -->|Assignment confirmed| E
    E --> F[Department head reviews and assigns officer]
    F --> G[Officer records field work]
    G --> H[Officer submits completion evidence]
    H --> I{Supervisor verifies?}
    I -->|Further work required| G
    I -->|Approved| J[Verified progress or resolution]
    A -.-> K[Citizen tracking]
    E -.-> K
    G -.-> K
    J -.-> K
```

A submitted complaint is not automatically treated as resolved. Department assignments, field work and verification represent separate stages. Complex or uncertain complaints may enter a review queue; independently identified issues can be routed to up to two department categories.

## AI classifier

Awaaz-e-Awam integrates a trained, domain-specific complaint-understanding pipeline rather than relying on a paid chat-model API for each complaint. The repository contains versioned model artifacts, data and research tools, contextual routing rules and a privacy-processing engine.

```mermaid
flowchart LR
    A[Complaint text] --> B[Normalize and interpret language]
    B --> C[Trained classifier]
    C --> D[Context and routing checks]
    D --> E{Assignment confidence}
    E -->|Clear| F[Propose department categories]
    E -->|Uncertain| G[Review or clarification]
    F --> H[Privacy and persistence safeguards]
    G --> H
```

- The server validates submissions and makes authoritative routing decisions.
- Uncertain, ambiguous or privacy-sensitive reports may require manual review; the model is not infallible.
- The runtime bundles its model artifact with the Supabase Edge Function, while Python tooling supports offline experimentation, evaluation and reproducibility.
- The research documentation includes earlier model experiments, data provenance, leakage analysis and serving-parity checks. Historical benchmark scores are specific to their evaluated model and test partition, not a guarantee of current live accuracy.

Explore the [ML reference documentation](docs/ml/) and the [current intake function](supabase/functions/submit-classified-complaint/index.ts).

## Tech stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, React Router |
| Styling and components | Tailwind CSS, Radix UI, Lucide React |
| Localization | React language context, English LTR / Urdu RTL |
| Maps and location | Leaflet, browser geolocation |
| Backend | Supabase Auth, PostgreSQL, database functions and Row-Level Security |
| Classification and privacy | TypeScript inference, bundled model artifacts, Supabase Edge Functions (Deno) |
| Research | Python, machine-learning experiments and evaluation tools |
| Sessions | Cloudflare Pages Functions, server-side session modules and D1-backed session infrastructure |
| Deployment | Cloudflare Pages |
| Testing | Vitest, Testing Library, jsdom, Oxlint and GitHub Actions |

### Architecture

```mermaid
flowchart TD
    C[Citizen portal] --> UI[React application]
    H[Department head console] --> UI
    O[Field officer workspace] --> UI
    A[Admin console] --> UI
    P[Cloudflare Pages] -. serves app .-> UI
    UI --> S[Session and service layer]
    S --> AUTH[Supabase Auth]
    S --> DB[(PostgreSQL and RLS)]
    S --> EF[Supabase Edge Functions]
    EF --> ML[Bundled classifier and privacy engine]
    EF --> DB
    EF --> ST[Private evidence storage]
```

Staff access is role-scoped. The system includes MFA flows, database access policies and server-side validation. These controls still require ongoing integration, security and operational testing; no public README can certify full security.

## Design identity

| Civic Maroon | Editorial Black | Paper White | Pure White |
| --- | --- | --- | --- |
| `#681822` | `#141414` | `#F7F6F3` | `#FFFFFF` |

The visual identity draws on editorial civic-service design: a restrained maroon accent, clean form steps, readable progress cards and bilingual typography. The Urdu interface uses right-to-left layout and localized department labels.

## Getting started

Use **Node.js 24** and npm. Clone the repository and install locked dependencies:

```bash
git clone https://github.com/Fahadali9932/awaaz-e-awaam.git
cd awaaz-e-awaam
npm ci
npm run dev
```

For local UI exploration, leave the placeholder backend values in `.env.example` unconfigured. The application contains mock/local service paths; live-only authentication and operational functions need a configured backend.

### Connect an isolated development backend

Copy `.env.example` to `.env.local` and configure browser-safe credentials for an authorized isolated Supabase environment:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

The repository contains [database migrations](supabase/migrations/), [operational SQL](supabase/operations/) and [Edge Functions](supabase/functions/). Review the deployment and migration sequence before applying any SQL. Some operational changes and protected session gateways require additional server-side configuration; environment variables alone do not provision the complete system.

Never commit service-role credentials, CAPTCHA secrets, session encryption keys, private tracking numbers or real citizen data. Do not connect a development instance to live complaint records for testing.

### Quality checks

```bash
npm run lint
npm test
npm run build
npm run preview
```

The production build runs TypeScript checking before Vite bundles the application. The repository also contains [automated GitHub Actions workflows](.github/workflows/) and [verification utilities](scripts/) covering application, classifier and security regressions. Use authorized synthetic data in isolated environments for end-to-end testing.

### Deployment

The public site uses **Cloudflare Pages**, with the following production frontend configuration:

- Build command: `npm run build && node scripts/prepare-recovered-hosting.mjs`
- Output directory: `dist`
- Production branch: `main`

Portal-target build commands are also available: `npm run build:citizen`, `npm run build:management` and `npm run build:fieldwork`.

The hosting preparation script generates homepage metadata, indexing restrictions, security headers and the sitemap. Separate provisioning, authorized migrations, Edge Function deployment, session gateway configuration and release verification are required to operate the backend.

## Project structure

```text
awaaz-e-awaam/
├── public/              # Brand assets, manifests and service workers
├── src/
│   ├── components/      # Shared UI and civic widgets
│   ├── features/        # Citizen, department and admin modules
│   ├── i18n/            # Localization
│   ├── routes/          # Portal navigation and access boundaries
│   ├── services/        # Complaint and operational service layer
│   └── test/            # Application regression tests
├── supabase/
│   ├── migrations/      # Database schema and policies
│   ├── functions/       # Edge Functions and bundled inference
│   └── operations/      # Operational database changes
├── functions/           # Cloudflare Pages Functions
├── server/              # Citizen and staff session gateways
├── ml/                  # Classifier research and model tools
├── data/                # Versioned research and evaluation data
├── academic/            # Academic evaluation material
├── scripts/             # Build and verification utilities
└── docs/                # Architecture, development, ML and QA references
```

## Documentation

| Resource | Purpose |
| --- | --- |
| [Architecture](docs/ARCHITECTURE.md) | Original architecture blueprint and design decisions |
| [Developer guide](docs/DEVELOPMENT.md) | Development workflow and conventions |
| [ML documentation](docs/ml/) | Model experiments, evaluation and deployment references |
| [Security documentation](docs/security/) | Security design, release and verification notes |
| [QA archive](docs/QA_ARCHIVE.md) | Historical milestone reports and evidence |

Some documents describe earlier development phases. Consult current source and verified deployment configuration before using historical instructions.

## Roadmap

| Status | Capability |
| --- | --- |
| Implemented in academic system | Bilingual intake, guest/private tracking, classifier-assisted routing, department head and field officer workflows, administrative review |
| Ongoing validation | Authentication and MFA journeys, privacy boundaries, classifier quality, cross-device accessibility and field-evidence workflows |
| Before broader release | Separate and reconcile deployment environments, confirm operational support, undertake independent security and privacy review |
| Future expansion | Additional districts and service categories, verified departmental partnerships, wider multilingual coverage and operational analytics |

The current deployment is an academic demonstration. GPS capture and incident photos are required for complaint intake; geographic intake restrictions are temporarily relaxed. Receiving a complaint from outside the original Karachi/Sindh focus does not imply that a local authority can act on it.

## Team

**Greenwich University — Software Engineering Capstone**

| Name | Role |
| --- | --- |
| Fahad Ali | Team Leader & Lead Developer |
| Four fellow team members | Capstone project contributors |

The team acknowledgment follows the project's published [About page](https://awaaz-e-awam.pages.dev/about).

---

<div align="center">

**آوازِ عوام — A clearer way to be heard.**

[Visit Awaaz-e-Awam](https://awaaz-e-awam.pages.dev/) · [Report a software issue](https://github.com/Fahadali9932/awaaz-e-awaam/issues)

</div>
