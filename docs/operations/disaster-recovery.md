# Backup and disaster recovery

Status: proposed architecture; owner approval pending. Targets are not measured results.

Proposed initial objectives: RPO15min, RTO4h for database-backed writes; immutable static runtime recovery1h. Targets require a suitable managed plan and measured restore drills. No backup exists in Phase01.

Enable managed PITR with verified window >=7d, daily encrypted logical backup to a separately credentialed account/store retained30d, and immutable artifact/version retention while referenced. Monitor backup completion and perform monthly sample restore and quarterly full recovery. Secret manager/key recovery must be part of the procedure; encrypted backup without keys is unusable.

Procedure: declare incident and freeze writes; determine last trustworthy point; provision isolated restore environment; restore DB and object inventory; reapply deletion tombstones/legal holds; verify checksums/FKs/tenant isolation/known quotes and active publication artifacts; rotate credentials if exposure suspected; switch traffic through controlled DNS/routing; reconcile jobs/outbox/webhooks with idempotency; reopen writes; measure actual RPO/RTO. Do not replay side effects blindly.

If app deploy fails but data is compatible, revert image. If migration corrupts data, restore or forward-repair using approved plan, explicitly account for writes after restore point. Reconcile nonterminal PostgreSQL jobs against BullMQ after a Redis restore. Requeue missing work with the original dedupe key. Keep terminal failures quarantined and verify external delivery receipts before replay. Regional disaster may require manual provider migration, documented DNS/key access and compatible storage export. No active-active multi-region writes initially.

Retention/deletion: restored backups may contain deleted PII; tombstone replay precedes external access. Backups are not an excuse to keep live deleted data indefinitely. Restrict restore access, audit downloads and rehearse owner absence.
