# Operating cost model after stack amendment

Status: previous provider estimates superseded. Current prices and exact plans are pending an explicitly approved architecture follow-up; no procurement or infrastructure is authorized.

Budget the approved stack as: Vercel frontend seats/builds/functions/transfer + Railway NestJS and worker CPU/RAM/transfer + Redis persistence/capacity + Supabase database/Auth MAU/Storage/egress/backup + Resend email + Sentry/telemetry + per-provider AI tokens and document processing. Include staging, backups, tax, contingency and cross-provider regional traffic.

Reuse usage scenarios from observability, but validate the amendment's 1000-concurrent-user workload before sizing plans. Calculate AI cost per operation from measured tokens, selected model rates, retry/repair factor and cache eligibility; apply workspace caps. No model price or compatibility is assumed verified.

The obsolete Render/R2 price paragraphs and prior scenario totals were removed because they do not price the approved stack. Current provider quotes, residency, payment eligibility and recovery-plan costs remain pending. See [scalability strategy](scalability-strategy.md).
