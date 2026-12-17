# Studio and rendering architecture

Apply the approved [feature registry](../product/feature-registry.md): shared English/Urdu/Spanish/Dutch/Arabic-ready locale contracts, RTL/LTR, locale-independent arithmetic and isolated sample-customer mode. next-intl serves Studio where appropriate; public rendering must not import Studio localization/editor dependencies. Use approved Recharts only where chart outputs require it, with lazy loading and accessible table alternatives.

Status: proposed specification; approval pending. No implementation exists.

## Surfaces and module responsibilities
Dashboard lists widgets/status; template library and guided wizard instantiate drafts; editor changes schema; pricing/rules editor exposes typed business choices; document review compares source cells and proposed rates; approval view shows exact immutable version/diff/tests; publishing shows active version and distribution; lead management and analytics are authorized read models; settings manages brand/profile/membership; platform admin uses a separate privileged route group.

Shared renderer consumes only PublicProjection, typed inputs, evaluation adapter and capability registry. Studio preview and public runtime use the same renderer package/version and formatting semantics. Registry entries define input/output types, props schema, states, accessibility behavior and supported renderer version. Initial controls: number, text, select, checkbox, radio, date (later), step navigation, result value, explanation, comparison/table and optional lazy chart. No arbitrary React/HTML injection. Studio-only property editors are never in the public package.

Use server evaluation for outputs whose dependency closure includes confidential data. Public browser evaluations occur in a cancellable worker; debounce 150ms and cancel stale requests, sequence responses so earlier results cannot overwrite newer inputs. Errors are attached to fields and an accessible summary. Results show version and quote validity where relevant.

## Draft editing
Autosave after 750ms idle with If-Match revision; serialize writes per draft. Server atomically increments revision; 409 returns current revision and changed paths. Never last-write-wins silently. Client keeps unsaved local state and offers explicit diff/reapply; closing with unsaved work warns. Each autosave changes the current row and revision counter. Keep bounded immutable checkpoints on explicit saves, before migration or restore. Restoring creates a new revision. Undo/redo uses local inverse patches up to 100 operations; server revision log is not a collaborative CRDT. Undo after concurrent change requires rebase/review.

Use one renderer for authenticated drafts, token-restricted frozen previews and live publications. Mark simulations visibly and exclude production leads, analytics, billing and notifications. Test widths of 360, 768 and 1280 pixels alongside accessible loading, empty, error and success states. Target at most 150 KB (150,000 bytes) of initial compressed JavaScript for a simple widget and 30 KiB of CSS. Load charts only when used. Targets require measurement.
