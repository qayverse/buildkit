# Deterministic rules engine

Status: proposed; owner approval pending. Research date: 2026-12-18. Specifications only.

## Grammar and value types
Normative expression grammar (JSON discriminated union):
```text
Expr := {kind:"literal", value:Value}
      | {kind:"ref", scope:"input"|"computed"|"business", id:Id}
      | {kind:"call", op:OperatorId, args:Expr[]}
      | {kind:"if", condition:Expr, then:Expr, else:Expr}
      | {kind:"lookup", table:Id, keys:Expr[], column:Id}
Value := {type:"decimal", value:DecimalString}
       | {type:"money", value:DecimalString, currency:ISO4217}
       | {type:"quantity", value:DecimalString, unit:UnitId}
       | {type:"boolean", value:Boolean}
       | {type:"string"|"enum"|"date"|"instant", value:String}
```
IDs match [a-z][a-z0-9_]{0,63}. No property paths, executable strings, eval, generated functions, shell or network operations. Arrays/tables have declared homogeneous types and bounded lengths. No implicit null/zero/empty-string conversion. Missing required references return INPUT_REQUIRED; optional data must be handled by an explicit presence condition.

## Registry and evaluation
Each versioned operator defines arity, input/output types, unit rules, purity, estimated cost, stage and browser eligibility. MVP: add/sub (2 same compatible values), mul/div (2 decimals or quantity with declared compatible dimensions), min/max (1 bounded nonempty vector), sum/count (1 vector), round (value, integer scale, enum mode), comparisons (2 comparable values), and/or/not (booleans), select/filter/rank (bounded declarative predicates), tier (quantity/table), weightedSum (answer map/weight table). Lookup and if are grammar nodes. No general callback or loop.

Validate structure, whitelist operators, resolve IDs, infer types and construct a dependency DAG from all branches. Detect cycles with a visiting stack and return a path. Topological order is lexicographic by ID among ready nodes. Evaluate lazy if branches; dependency analysis still checks both branches. Evaluate each needed node once. For interactive local edits, invalidate the changed inputs and their transitive dependants. Clear all memoized values on version, snapshot or session change. Never share results between visitors. Table lookup requires unique typed keys; absent keys fail unless a declared fallback is approved. Sum of empty vector is zero of declared type; min/max empty fails. Decision trees require a default leaf; ties in ranking break by stable candidate ID, never randomness.

## Numeric contract
Parse canonical finite decimal strings (no exponent notation in stored input), normalize negative zero to zero. At most 18 integer and 12 fractional input digits; reject excess precision rather than silently round. Internal decimal.js context: 34 significant digits, HALF_EVEN. Reject nonfinite values and absolute magnitude >= 10^24. Output money scale is a versioned currency policy (0–4 digits); default USD scale 2, HALF_UP at line item, then sum rounded line items. Tax/discount rounding order must be an explicit approved rule. No implicit currency conversion. Addition/subtraction requires identical dimensions/currency; multiplication/division requires registry-supported result dimensions. Affine temperature conversion is future-only.

Later amortize operator: fixed nominal annual rate /12, monthly payments, n integer 1–600; zero rate uses principal/n. Monthly interest rounded at approved currency scale; last payment adjusted to remaining principal plus interest. Calendar starts from explicit date; end-of-month policy is pinned. Reverse solver: bracketed monotonic function, max 100 iterations, tolerance 10^-8 in declared unit, return residual and fail if unconverged. Interpolation is linear between sorted unique knots, no extrapolation by default. Scientific functions and probabilistic Monte Carlo are deferred.

## Determinism and budgets
Result is a function of normalized inputs, complete configuration checksum, schema version, engine version, explicit snapshot hashes and explicit evaluation date/time. No ambient clock, locale, randomness or network reads. Display locale never changes arithmetic. Replays pin all versions.

Initial limits: configuration 1 MiB, 200 inputs, 500 computed nodes, AST depth 32, 5,000 AST nodes, 10,000 rate-table rows, 50 outputs, 20 steps, 100 scenarios, 600 schedule rows and 50,000 weighted operations per evaluation. Static cost sums table scans and nested products; reject before execution. Worker/server watchdog 250 ms CPU target and 1 s hard wall timeout; browser worker 100 ms target/500 ms abort. Wall time failure is availability behavior, not an alternative numeric result. Benchmarks must validate budgets before launch.

Error object: {code,path,nodeId?,safeMessage,retryable:false}; codes INPUT_REQUIRED, TYPE_MISMATCH, UNIT_MISMATCH, UNKNOWN_REF, CYCLE, DOMAIN_ERROR, DIV_ZERO, LOOKUP_MISSING, OVERFLOW, BUDGET_EXCEEDED, UNSUPPORTED_VERSION. Never return confidential expression text or private lookup keys to visitors.

## Browser/server split
Only allowlisted public projection expressions whose entire dependency closure is public may execute in a browser worker. Any confidential rate, internal margin, provenance or private predicate forces that output to server execution; visibility conditions cannot reveal private dependencies. Public output is intentionally disclosed, but repeated queries can infer prices: quotas and coarser outputs reduce, not eliminate, this residual risk.

Every persisted quotation is recalculated server-side from the exact active version and snapshots. Reject stale publication generation with 409 and request reconfirmation; never accept client totals. Store canonical inputs/result/hash and quote expiry. An idempotency record binds workspace, actor or public session, operation, key and request hash. Preview results never create live leads, billing usage or production quotations.

## Verification specifications
Exact decimal addition 0.1+0.2=0.3; USD 3×12.50=37.50; HALF_UP 1.005=1.01; HALF_EVEN 1.005=1.00; negative rounding symmetry; zero-rate principal 1200/12=100; progressive slabs 100 at 10% plus 50 at 20%=20. Properties: replay byte-equivalent canonical results, currency mismatch rejection, monotonicity only for declared nonnegative tariffs, bounded schedule sum equals principal, projection never contains secret sentinel values. Fuzz depth/cycles/prototype keys/unknown operators and compare independent handwritten or spreadsheet-reviewed fixtures. Do not use the same formula implementation as its own oracle.
