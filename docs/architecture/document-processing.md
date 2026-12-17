# Document-to-widget pipeline

Approved parser choices: PDF.js, ExcelJS and CSV Parse, executed in isolated asynchronous BullMQ workers with private Supabase Storage. Parser choice does not waive scanning, resource limits, formula-execution prohibition or human approval requirements below.

Status: proposed specification; approval pending. No implementation exists.

Create Document row in pending_upload state after workspace quota check. Issue signed PUT target bound to random object key, checksum/content length and 10-minute expiry. Finalize verifies object metadata/hash and enqueues durable job; abandoned uploads expire after 24h. Private bucket forbids public listing/reads; downloads require authorization and 60-second signed URL.

States: pending_upload -> quarantined -> scanning -> extracting -> review_required -> approved/rejected; failed may retry only transient faults. Never make unscanned bytes available to normal parsers or public clients. Proposed initial bounds: 20 MiB upload, PDF 100 pages, XLSX 10 sheets/100k cells, CSV 50k rows/100 columns, expanded archive 100 MiB and compression ratio <=100, 60s parse wall limit, 512 MiB worker memory. Reject encrypted/password-protected files and macro-enabled spreadsheets initially. Verify signatures/content, not extension alone. No formula/macro execution, external workbook links, network requests or embedded scripts. Reject formula cells needing evaluation; cached values require explicit review. Sanitize CSV exports against spreadsheet injection.

Parsing occurs in disposable non-root worker with no general outbound network, read-only filesystem except bounded temp space, limited CPU/memory and cleanup on cancellation. Malware scanner failure blocks processing. Extract PDF text/tables and spreadsheet cell values; scanned PDFs return OCR_REQUIRED. OCR is later via a reviewed isolated/provider adapter, with per-page budget and separate privacy approval.

Normalize units, decimal separators, currencies, merged headings and candidate rows. Preserve original hash, page/sheet/cell ranges, extractor version and excerpt hashes for each candidate. Confidence is a review hint, not correctness proof. Flag missing units, conflicting values, uncertain OCR and inferred headings; require user confirmation for every business-critical rate.

Approved rate-card version is immutable. Widget versions snapshot exact referenced rows/hash. A new rate-card upload generates a structured old/new delta and new draft proposals, never changes live calculations. Multiple widgets can reuse the same approved card version. Cross-tenant rate reuse is forbidden.

Retry transient storage/provider faults using at most 3 retries after the first attempt with 5s/30s/120s backoff, bounded by job expiry. Parsing validation errors are terminal. Job checkpoints are idempotent by document hash/extractor version; attempt-generation checks prevent stale workers publishing results.

Proposed retention, subject to legal review: rejected/quarantine uploads 7 days, unapproved sources 30 days, approved source files while referenced plus 90 days after last reference; extraction scratch 24h; deletion jobs remove originals/derived artifacts and audit metadata excluding content. Backup expiry applies separately. Legal holds suspend deletion under audited authorization; notify owner of the consequence.
