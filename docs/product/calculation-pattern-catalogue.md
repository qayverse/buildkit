# Calculation and decision pattern catalogue

Status: proposed; owner approval pending. Research date: 2026-12-18. Specifications only.

All numeric inputs are canonical decimal strings, integers where counts are required, never binary JSON numbers for money. Money adds currency; quantities add a unit ID; predicates are booleans; enum values are stable IDs. Decimal arithmetic uses 34 significant digits and HALF_EVEN intermediate operations; approved outputs explicitly choose scale and rounding. Integer counts are exact. Dates use explicit calendars/timezones. Each row inherits type/reference checking, bounded inputs and precision tests; its listed failure modes are additional. No industry-specific hardcoded engine is permitted.

| Pattern | Required inputs / types | Allowed operations | Output | Validation / failures | Required representative tests | Stage |
| --- | --- | --- | --- | --- | --- | --- |
| Arithmetic | decimal operands | add/sub/mul/div | decimal | division by zero, overflow | 0.1+0.2=0.3; denominator zero | MVP |
| Percentage | decimal base and ratio | mul/div | decimal | percent vs fraction ambiguity | 20% of 50=10 | MVP |
| Fixed charges | money constant | add | money | wrong currency | fixed 25 with zero quantity policy | MVP |
| Per-unit charges | quantity and money/unit | mul | money | negative quantity, mismatched unit | 3 × 12.50=37.50 | MVP |
| Tiered pricing | sorted bounds and rates | tier lookup | money | overlap/gaps; whole-order vs marginal | boundary ± smallest unit | MVP |
| Progressive slabs | bounds and marginal rates | clamp/sum | money | gaps/overlap, wrong marginal semantics | 100@10% +50@20%=20 | Later |
| Conditional pricing | bool and two same-type values | if | typed value | missing condition; incompatible branches | unchosen divide-zero branch not evaluated | MVP |
| Lookup tables | typed unique key and rows | exact lookup | typed cell | missing/duplicate key | exact hit and explicit missing error | MVP |
| Matrix pricing | two enum keys and matrix | lookup tuple | money | missing cell | every allowed pair | MVP |
| Multi-variable formulas | typed references | expression DAG | typed value | unknown references/cycles | permutation of definition order | MVP |
| Compound calculations | principal/rate/count | integer power | decimal | negative period, exponent budget | zero rate and n=0 | Later |
| Recurring calculations | state/payment/count | bounded recurrence | table | count limit, accumulated rounding | known schedule and final balance | Later |
| Date-dependent | ISO date, effective intervals | date lookup | typed value | ambiguous interval | effective-date boundary | Later |
| Time-based | timestamp pair and zone | duration | decimal hours | DST or reversed interval | DST transition with explicit zone | Later |
| Dimension/unit | value + unit | convert/mul | quantity | incompatible/affine units | m to cm and reject kg to m | Later |
| Range estimation | lower/upper coefficients | interval operations | range | lower > upper | conservative bounds | Later |
| Aggregation | bounded typed rows | sum/min/max/count | scalar | empty min/max | empty sum=0; mixed units rejected | MVP |
| Package configuration | options and constraints | filter/add | selection+money | incompatible options | invalid combination rejected | MVP |
| Weighted scoring | answers/weights | weighted sum | score | missing answer, invalid weight | ties and all-zero weights | MVP |
| Decision trees | predicates/leaves | first-match branch | decision | unreachable or uncovered branch | exhaustive leaves and default | MVP |
| Comparison logic | comparable alternatives | sort/difference | comparison table | inconsistent currencies | stable tie order by ID | MVP |
| Schedule generation | principal/rate/calendar | amortize | schedule | unpayable loan, max periods | zero rate; payoff residual | Later |
| Reverse calculations | target and monotone domain | bounded bisection | value+residual | no bracket/nonconvergence | boundary solution and impossible target | Later |
| Constraint selection | candidates/constraints | filter/rank | IDs | no feasible candidate | empty valid result with explanation | MVP |
| Interpolation | ordered points/query | linear interpolate | decimal | duplicate x, extrapolation | exact knot and out-of-range rejection | Later |
| Scenario simulation | bounded input variants | evaluate each | table | scenario budget | replay order independence | Later |
| Scientific formulas | dimensioned values | approved functions | quantity | domain/precision uncertainty | independent domain oracle | Deferred |
| External references | snapshot ID/hash | lookup only | typed value | stale/missing snapshot | replay same snapshot hash | Later |
| Hybrid calculations | composed typed patterns | DAG composition | typed outputs | cumulative complexity | end-to-end budget and lineage | MVP subset |

Use cases map directly to the [market capability matrix](../research/market-capability-analysis.md) and [ten schema examples](../architecture/widget-examples.md). Future operators require registry/version changes, independent numerical fixtures and explicit rollout; presence in this catalogue does not imply MVP execution support.
