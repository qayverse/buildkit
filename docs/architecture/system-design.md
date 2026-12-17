# System design

Status: proposed architecture for owner review; not approved or implemented. Research date: 2026-12-18.

## Recommendation and alternatives
The approved TypeScript modular monolith uses Next.js Studio on Vercel and a NestJS API with independent BullMQ workers on Railway. Supabase provides PostgreSQL, Auth and private Storage. Prisma handles database access and Redis coordinates jobs and distributed limits. Deliver the public renderer separately from Studio. Route its API to the same domain services with dedicated quotas. Split public API deployment only if measurements justify it.

| Option | Benefits | Costs / decision |
| --- | --- | --- |
| Single synchronous full-stack app | Minimal infrastructure | Rejected: parsing and AI would consume request capacity |
| Modular monolith plus workers | Transactional consistency, shared contracts, few services | Recommended; protect DB and public requests with separate pools and limits |
| Next.js frontend and NestJS backend | Explicit approved transport and deployment boundaries | Approved by owner amendment; modular monolith domain remains shared |
| Event-driven microservices | Independent scaling | Rejected for MVP: distributed consistency, tracing and operational overhead |
| Independent public runtime | Small bundle, different trust boundary, CDN delivery | Recommended static artifact; shared renderer semantics, no Studio code |

Domain ownership: Identity owns sessions/memberships; Authoring owns drafts/discovery/templates; Calculation owns validation/evaluation; Publishing owns approvals/version pointers; Documents owns extraction/rates; Conversion owns leads/quotes; Growth owns analytics/billing; Platform owns operations/audits. These are code boundaries, not proposed teams or services. Owners are engineering responsibilities until named people are assigned.

## System context
```mermaid
flowchart LR
 Owner[Business owner] --> BK[BuildKit]
 Visitor[Customer] --> Widget[Public widget]
 Widget --> BK
 BK --> AI[AI provider - authoring only]
 BK --> Mail[Email provider]
 BK --> Pay[Subscription provider]
 Owner --> Host[Business website]
 Host --> Widget
```

## Containers and trust boundaries
```mermaid
flowchart TB
 subgraph Untrusted
 S[Studio browser]
 P[Public iframe browser]
 end
 subgraph Application
 API[NestJS REST API]
 W[Background workers]
 end
 S -->|secure cookie and CSRF| Studio[Next.js Studio]
 Studio -->|access token| API
 Studio --> AuthService[Supabase Auth]
 P -->|public capability and quotas| API
 API --> DB[(PostgreSQL)]
 API --> O[(Private object storage)]
 W -->|read committed outbox| DB
 W -->|enqueue identifiers| Q[Redis and BullMQ]
 Q --> W
 W --> O
 W -->|restricted egress| Providers[AI and email]
 CDN[CDN static renderer] --> P
```

## Component and dependency view
```mermaid
flowchart LR
 Routes[Transport adapters] --> Services[Domain services]
 Services --> Auth[Policy checks]
 Services --> Engine[Pure engine]
 Services --> Repo[Repository adapters]
 Repo --> DB[(Database)]
 Renderer[Renderer registry] --> Contracts[Versioned contracts]
 Engine --> Contracts
 Services --> Contracts
```
Domain modules never import HTTP/UI frameworks. No renderer import may reach private database, rate or provider modules. Validate this with build dependency rules and public-artifact inspections.

## Deployment view
```mermaid
flowchart LR
 Internet --> Edge[CDN and request controls]
 Edge --> Static[Vercel public assets and Next.js Studio]
 Edge --> Web[Railway NestJS replicas]
 Web --> DB[(Supabase PostgreSQL)]
 Worker[Railway BullMQ worker] --> DB
 Worker <--> Redis[(Redis)]
 Web -->|rate limits| Redis
 Web -->|verify identity| Auth[Supabase Auth]
 Worker --> Store[(Private Supabase Storage)]
 Web --> Store
 Worker --> External[Approved providers]
```

## Data flow
```mermaid
flowchart LR
 Input[Questionnaire / manual / document / AI] --> Draft[Untrusted draft]
 Draft --> Validate[Structural and semantic validation]
 Validate --> Version[Immutable complete version]
 Version --> Approve[Business approval of checksum]
 Approve --> Project[Allowlisted public projection]
 Project --> Publish[Atomic active pointer]
 Publish --> Run[Version-bound evaluation]
 Run --> Quote[Server-recalculated quotation]
```
All paths converge before approval. A public projection is a newly constructed allowlist, never a private object with a few properties deleted.

## Critical publication sequence
```mermaid
sequenceDiagram
 actor Owner
 participant API
 participant DB
 participant Storage
 Owner->>API: validate draft with revision
 API->>DB: freeze immutable version and checksum
 Owner->>API: approve version and checksum
 API->>DB: record current permission and approval
 Owner->>API: publish expected generation
 API->>Storage: prepare public artifact
 API->>DB: lock publication, verify approval, swap pointer, outbox
 DB-->>API: committed generation
 API-->>Owner: publication receipt
 Note over DB,Storage: Failed pointer commit leaves collectible orphan artifact
```

## Critical calculation and ingestion sequences
```mermaid
sequenceDiagram
 participant Visitor
 participant API
 participant Engine
 participant DB
 Visitor->>API: inputs, publication generation, idempotency key
 API->>DB: resolve active version and snapshots
 API->>Engine: validated inputs and exact versions
 Engine-->>API: canonical result
 API->>DB: lock and recheck generation before quote, lead, receipt and outbox commit
 API-->>Visitor: quote receipt; never trust submitted totals
```
```mermaid
sequenceDiagram
 participant Editor
 participant API
 participant Storage
 participant DB
 participant Queue
 participant Worker
 Editor->>API: request bounded upload
 API-->>Editor: short-lived signed target
 Editor->>Storage: upload bytes
 Editor->>API: finalize upload
 API->>DB: commit extraction job and outbox
 Worker->>DB: read pending outbox
 Worker->>Queue: enqueue stable job ID
 Queue-->>Worker: deliver job
 Worker->>Storage: scan and parse in isolation
 Worker->>DB: commit normalized candidates and provenance
 Editor->>API: fetch authorized review data
 Editor->>API: review and approve rate-card version
```
