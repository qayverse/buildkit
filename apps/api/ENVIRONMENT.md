# Which env file goes where?

**Railway API uses `.env.railway.api`. Railway delivery worker uses `.env.railway.worker`. Do not import all six files.** These are local secret handoff files: their contents are pasted into each Railway service's Variables → Raw Editor. Railway uses its service variables at runtime; it does not automatically choose a file by its name.

| File                  | Purpose                                                                                            | Import to Railway?               |
| --------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------- |
| `.env`                | Running/debugging the API from this laptop; includes migration/local-path settings                 | No                               |
| `.env.example`        | Committed reference with placeholders; not real credentials                                        | No                               |
| `.env.railway.api`    | Production API service variables, restricted application DB role and portable TLS certificate path | **API service only**             |
| `.env.railway.worker` | Production delivery worker variables, separate restricted delivery DB role                         | **Delivery worker service only** |
| `.env.worker`         | Local mail-capture worker used by local scripts                                                    | No                               |
| `.env.worker.hosted`  | Optional laptop diagnostics against hosted services, including laptop certificate paths            | No                               |

## Fix the current deployed blocker first

Latest connected check: `Redis-DKyM` is now live. The owner approved removing the duplicate `Redis` service and its `redis-volume`; both were deleted. The API and one Redis remain. The API currently has only `REDIS_URL` plus the three public origin/URL variables; the runtime database/Supabase secrets still need importing from `.env.railway.api`. Those three public values were saved without an automatic redeploy so they can apply with the full env import in one deployment. Automated secret import was blocked by approval review because the proposed transfer would serialize credentials to stdout; use the Railway Raw Editor for that manual secret handoff instead.

Budget: no additional service, replica or background worker is started without owner authorization. Notification delivery credentials are still missing, so an extra delivery-worker service has not been started. Reading billing showed trial usage of $0.47 ($0.43 agents and $0.04 containers/volumes) and a $0 current bill; this is an observed snapshot, not a future-cost guarantee. No Railway AI agent job was started by this task.

Live check on 2026-12-19: Railway `/api/v1/health` returns 200, but `/api/v1/auth/session` returns **503 `LIMITER_UNAVAILABLE`**, even after a successful real Supabase login. Fix the deployed API's Redis connection before testing dashboard writes. A health response alone does not prove Redis, auth or the database are working. Keep `RATE_LIMIT_ENABLED=true`; disabling the limiter is not the fix.

In the Railway **API service** → Variables, keep `REDIS_URL` pointing to the remaining `Redis-DKyM` service. The original UUID-style reference targets service `3ce1f693-b3b6-484b-9bd3-d9b24e6863d7`, which is `Redis-DKyM`; it was previously undeployed. A name-based reference is `${{Redis-DKyM.REDIS_URL}}`. Use **Add Reference** rather than guessing a namespace. Apply **Deploy Changes** after importing the rest of the API env, then verify `/api/v1/auth/session` with a signed-in account. Never paste a Railway reference expression literally into a laptop Redis client; Railway resolves it only inside Railway.

Set these API service variables too (already prepared in the API handoff):

```dotenv
CORS_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000,https://thebuildkit.vercel.app
STUDIO_ORIGIN=https://thebuildkit.vercel.app
API_PUBLIC_URL=https://buildkit-production-9d3d8f6a.up.railway.app
```

Production browser CORS preflights currently return 404 without allow-origin headers, so the deployed allowlist must also be applied. Studio normally uses its same-origin server proxy; its localhost Invalid origin rejection was a separate exact-host mismatch. Studio now accepts the two HTTP loopback aliases only on its configured port, while hosted origins remain exact matches. No wildcard or additional public origin is allowed by that helper.

Reference: [Railway variables](https://docs.railway.com/variables), [reference syntax](https://docs.railway.com/variables/reference), [Redis](https://docs.railway.com/databases/redis).

## Studio: four variables only

File: `apps/studio/.env.local`.

```dotenv
STUDIO_ORIGIN=http://localhost:3000
BUILDKIT_API_URL=https://buildkit-production-9d3d8f6a.up.railway.app
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
```

Use the existing real Supabase values. Do not put database passwords, secret/service-role keys or Redis credentials into Studio. Restart Studio after env changes. Supabase URL Configuration should allow both local `/auth/callback` URLs if Google sign-in is used; the local password-login test does not require an OAuth redirect.

## API service variables and commands

Import `.env.railway.api`; keep its restricted `DATABASE_URL`, Supabase verification/storage values and shared `NOTIFICATION_SIGNING_KEY`. `DIRECT_URL` belongs to controlled migration/build operations, never the running API/worker. Do not copy absolute Windows CA paths to Railway. Existing portable paths reference the checked-in public `apps/api/prisma/supabase-ca.crt`.

From repo root:

```sh
pnpm --filter @buildkit/api prisma:generate && pnpm --filter @buildkit/api build
pnpm --filter @buildkit/api start
```

The first line is the build command; the second is the start command. Keep the existing working deployment build configuration if it already generates Prisma. Railway supplies `PORT`; the public domain target must match the listening port. Healthcheck: `/api/v1/health`.

The handoff also contains existing Polar/AI feature settings. Free workspace/draft tests do not require collecting a payment or changing a subscription. Real checkout needs configured Polar product IDs, API token and webhook secret. AI authoring needs a selected provider/model/key. Empty provider credentials are not proof those integrations work.

## Delivery worker: a separate service, when needed

Create a service from the same repo/branch, with repo root as the root directory. Use the same API build command above. Import **only `.env.railway.worker`** into this service's Variables, then use this start command:

```sh
pnpm --filter @buildkit/api exec node dist/crm/notification.worker.js
```

Required settings: `NODE_ENV=production`, restricted **session-pooler** `WORKER_DATABASE_URL` for `buildkit_delivery_worker`, the same Redis reference, the same `NOTIFICATION_SIGNING_KEY` as the API, `NOTIFICATION_DELIVERY_MODE=resend`, a real `RESEND_API_KEY`, a verified `NOTIFICATION_FROM`, and the actual `STUDIO_ORIGIN`/`API_PUBLIC_URL`. Retain the handoff's private Supabase Storage settings for approved cleanup jobs. No public domain, HTTP port or web healthcheck is needed for this background process.

**Current missing delivery settings:** the handoff's `RESEND_API_KEY` and `NOTIFICATION_FROM` are empty. Do not claim email delivery is configured until these are supplied and tested. `capture` mode is laptop-only and deliberately rejected in production. Worker deployment is optional for the basic dashboard/draft verification; do not create a paid service just to test a saved draft.

There are two other worker concepts in this repo:

- **Document processing** currently runs within the API process when `DOCUMENT_WORKER_ENABLED=true`, using `buildkit-documents` on Redis. No separate document-only launch command is implemented here.
- **`pnpm --filter @buildkit/api worker:start`** runs the foundation health-check queue only. It does **not** replace the delivery or document worker. Do not select it expecting emails/uploads to process.

No env file is removed because existing local scripts still use the local files. Their headers identify their purpose; production deploy needs only the two explicitly named Railway handoffs.
