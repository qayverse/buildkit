# Local authoring verification

Run `pnpm --filter @buildkit/api test:services` with the existing ignored local env. The isolated PostgreSQL/Redis suite includes real private uploads, queue processing, tenant denial, actual parser bytes and atomic credit reservation. `build` copies the PDF/XLSX worker asset into dist.

Local configuration uses STORAGE_DRIVER=local and DOCUMENT_WORKER_ENABLED=true. Production disallows the local driver. Select STORAGE_DRIVER=supabase, configure SUPABASE_URL, SUPABASE_SECRET_KEY and a private SUPABASE_STORAGE_BUCKET. Hosted verification is pending. Original files stay outside tracked source under tmp/private-uploads.

AI_PROVIDER accepts openai, google, anthropic or groq. Set AI_MODEL and AI_API_KEY. AI_BASE_URL is optional; plain HTTP is restricted to explicitly enabled loopback development fixtures. Missing configuration returns 503 without fabricated results. Provider calls have bounded retries, output limits and cancellation. Failed calls release reserved credits.

Imports accept at most 10 MB, 500 rate rows and 30 PDF pages. XLSX expansion is capped at 64 MB, with at most 1000 ZIP entries. Parser workers have a 20-second deadline and a 256 MB old-generation heap bound. Formula cells and scanned PDFs require reviewed text/CSV exports. These bounds are safeguards rather than measured throughput guarantees.

The dependency overrides patch spreadsheet uuid/unzipper/glob and Prisma config advisories. Spreadsheet consumers use glob.sync, which remains available; real binary XLSX round trips are tested. All SDKs and parser versions are pinned in the lockfile. Hosted provider delivery, OCR and automatic reviewed rate binding remain unverified or open as recorded in the root checklist.
