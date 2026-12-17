# Initial template catalogue

Status: proposed specification; approval pending. No implementation exists.

Prioritization is a hypothesis based on reusable coverage and observed quote-builder offers, not validated revenue.

| Template | Priority | Required business facts | Reusable coverage | Approval / fixture |
| --- | --- | --- | --- | --- |
| Printing quote | MVP 1 | paper/size rates, setup, quantity bounds | matrix, per-unit, add | 100 copies ×0.20 +10 =30 |
| Event package quote | MVP 2 | package rates, extras, exclusions | options, per-unit, branching | 100 guests ×75 +500 =8000 |
| Static shipping estimator | MVP 3 | zones, kg rates, max weight | lookup, per-unit | 2kg ×5 +3 =13 |
| Simple product configuration | MVP 4 | SKU options and compatibility | constraints, aggregation | 100 base +20 option =120 |
| Weighted product quiz | MVP 5 | questions, weights, candidate mapping | scoring, rank | score 3×2+1=7 |
| Service quote wizard | MVP extension | hourly/flat fees, service branches | discovery, steps, quote | 10×50+100=600 |
| ROI comparison | MVP extension | savings assumptions, investment | arithmetic, compare | (100×12-600)/600=1 |
| Mortgage / amortization | Later | financial conventions and reviewer | schedule, compound | zero rate principal 1200/12=100 |
| Solar sizing | Later | energy, irradiation, units, reviewer | dimension, constraint | 20/(5×0.8)=5kW |
| Eligibility assessment | Later | criteria, reasons, review/appeal | decision trees | age 18 threshold fixture |
| Tax estimator | Later | jurisdiction, dated reviewed slabs | progressive/date | boundary fixtures required |
| Engineering/health | Deferred | specialist safety validation | scientific patterns | no MVP publication |

Every row must acquire the complete TemplateVersion contract in [template engine](../architecture/template-engine.md): conditional discovery, required/optional facts, config/input schemas, rules, layout, outputs, actions, validation, tests and disclaimer. Optional branding/contact reuse must not block arithmetic validation. MVP is a proposed sequencing recommendation, not authorization to implement.
