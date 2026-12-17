# Data governance

Established: minimize collection and access; never use real customer data in fixtures. Classify credentials as secret, business documents/pricing and leads as confidential, operational metadata as internal, and only explicitly approved published content as public.

For each future dataset, record purpose, owner, tenant scope, lawful handling basis where applicable, storage/processor locations, access roles, retention, deletion/export and backup treatment. Do not send confidential uploads to an AI provider until its handling terms and the authorized product flow have been reviewed.

Redact sensitive payloads in logs and analytics; audit privileged access. Design deletion and retention across primary storage, caches, derived artifacts and backups. Jurisdictions, compliance obligations, retention durations, consent design and processor choices are pending; no legal compliance claim is made.
