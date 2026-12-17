# Representative widget specifications

Status: proposed specification; approval pending. No implementation exists.

Complete structural records for all ten examples are in [widget-example-configs.json](widget-example-configs.json). These are specification data, not an implemented application. The JSON fixtures model a minimal calculation core; the richer recommendation, comparison and domain requirements below remain mandatory for full templates.

## Shared explicit profile
These examples instantiate WidgetConfig 1.0.0, engine 1.0.0 for MVP, with empty extensions/dataSources/provenance unless stated. Metadata title is the example name; default locale en-US, timezone UTC; USD scale 2 HALF_UP line rounding; quote TTL 86400. Required input labels use the input ID as a message key. Layout is a stack of each input then outputs; A11y titleKey=title and polite result announcement. Theme overrides empty. Flow defaults one step main with all inputs and no next edges unless a multi-step sequence is stated. Lead policy disabled except quotation examples, which require email, purpose and consent text. All rates are confidential; server outputs are disclosed totals. Actions are quote for quotations, none otherwise. Tables require unique keys. No example is authorized for publication.

MVP examples use literal/ref/call/if/lookup grammar; future examples specify operator extension and cannot validate under the MVP registry. This explicit inheritance reduces repetition without inventing an industry engine.

## EX-01 Wedding quotation

Stage: MVP. Per-person catering plus fixed venue fee; guests integer 1–1000; USD. Steps guests -> package -> summary. Optional catering choices select a unique approved rate. Quote excludes availability.

Fixture: guests=100; additional constants 75, 500; expected primary result 8000. Required tests: valid fixture, missing input, lower/upper bound, invalid enum/unit, unauthorized table read, stale publication and repeat evaluation. Server recalculation must equal the displayed version-bound result.

## EX-02 Printing cost

Stage: MVP. Quantity integer 1–100000; approved paper/size tuple chooses rate. Setup charge fixed. Reject absent matrix pair; steps specification -> quantity -> summary.

Fixture: copies=100; additional constants 0.20, 10; expected primary result 30. Required tests: valid fixture, missing input, lower/upper bound, invalid enum/unit, unauthorized table read, stale publication and repeat evaluation. Server recalculation must equal the displayed version-bound result.

## EX-03 Mortgage amortization

Stage: Later. Future amortize principal=1200, annualRate=0, periods=12 produces monthly payment 100 and final balance 0. Nonzero rates require independent financial fixtures; excludes taxes/insurance.

Fixture: principal=1200; additional constants 0, 12; expected primary result 100. Required tests: valid fixture, missing input, lower/upper bound, invalid enum/unit, unauthorized table read, stale publication and repeat evaluation. MVP validator must return UNSUPPORTED_VERSION/operator for this example.

## EX-04 Solar recommendation

Stage: Later. Required kW = daily_kwh / (sun_hours × efficiency): 20/(5×0.8)=5. Filter panel packages capacity >=5 then rank cost. Unit registry, local irradiance snapshot and installer review required; not an engineering guarantee.

Fixture: daily_kwh=20; additional constants 5, 0.8; expected primary result 5. Required tests: valid fixture, missing input, lower/upper bound, invalid enum/unit, unauthorized table read, stale publication and repeat evaluation. MVP validator must return UNSUPPORTED_VERSION/operator for this example.

## EX-05 Shipping rate estimator

Stage: MVP. Declared kg weight, zone selects static per-kg rate 5 USD/kg and base 3 USD. No carrier live rates. Max weight 30 kg; volumetric rules are a later extension.

Fixture: weight=2; additional constants 5, 3; expected primary result 13. Required tests: valid fixture, missing input, lower/upper bound, invalid enum/unit, unauthorized table read, stale publication and repeat evaluation. Server recalculation must equal the displayed version-bound result.

## EX-06 Product configurator

Stage: MVP. Base item 100 plus compatible option 20. Constraints reject option IDs incompatible with base SKU. Optional quantity multiplier; stock availability not guaranteed.

Fixture: units=1; additional constants 100, 20; expected primary result 120. Required tests: valid fixture, missing input, lower/upper bound, invalid enum/unit, unauthorized table read, stale publication and repeat evaluation. Server recalculation must equal the displayed version-bound result.

## EX-07 Weighted recommendation quiz

Stage: MVP. Score=answer_score×2+1; rank non-sensitive products by explicit score table, stable ID ties. Three ordered questions; no diagnosis or protected-attribute profiling.

Fixture: answer_score=3; additional constants 2, 1; expected primary result 7. Required tests: valid fixture, missing input, lower/upper bound, invalid enum/unit, unauthorized table read, stale publication and repeat evaluation. Server recalculation must equal the displayed version-bound result.

## EX-08 Eligibility assessment

Stage: Later. Decision condition age>=18 AND region in approved set. Result informational only, with reason codes and contact path; not credit, employment or legal adjudication.

Fixture: age=18; additional constants 18, 0; expected primary result true. Required tests: valid fixture, missing input, lower/upper bound, invalid enum/unit, unauthorized table read, stale publication and repeat evaluation. MVP validator must return UNSUPPORTED_VERSION/operator for this example.

## EX-09 ROI comparison

Stage: MVP. ROI=(monthly_saving×12-investment)/investment =1 for investment 600. Compare alternatives on same period/currency; investment=0 returns domain error. Display 100% separately from numeric ratio.

Fixture: monthly_saving=100; additional constants 12, 600; expected primary result 1. Required tests: valid fixture, missing input, lower/upper bound, invalid enum/unit, unauthorized table read, stale publication and repeat evaluation. Server recalculation must equal the displayed version-bound result.

## EX-10 Multi-step business quotation

Stage: MVP. Service discovery -> scope -> hours/options -> contact -> summary. Total hours×rate+setup=600. Branch skips irrelevant service questions; require final confirmation before lead/quote.

Fixture: hours=10; additional constants 50, 100; expected primary result 600. Required tests: valid fixture, missing input, lower/upper bound, invalid enum/unit, unauthorized table read, stale publication and repeat evaluation. Server recalculation must equal the displayed version-bound result.

## Concrete grammar example: printing
For ROI comparison, evaluate two named scenarios A and B through the same annual-return expression; build rows {scenario,investment,annualSaving,roi} from those typed computed results. Fixture A=(600,100) gives ROI1; B=(1200,150) gives ROI0.5. Compare descending ROI with stable scenario-ID tie break; disclose that absolute savings differ. A comparison output binds this table and an optional bar chart uses scenario/roi. For solar/quiz, the structured examples additionally bind explicit recommendation IDs; a specialist_review outcome is not an equipment recommendation. For eligibility, an approved region enum predicate must be combined with the age threshold before a real template is publishable.

```json
{
  "id": "total",
  "valueType": "money(USD)",
  "classification": "confidential",
  "expression": {
    "kind": "call",
    "op": "add",
    "args": [
      {"kind":"call","op":"mul","args":[
        {"kind":"ref","scope":"input","id":"copies"},
        {"kind":"ref","scope":"business","id":"unit_rate"}
      ]},
      {"kind":"ref","scope":"business","id":"setup"}
    ]
  }
}
```
Business values unit_rate={type:money,value:"0.20",currency:"USD"} and setup={type:money,value:"10",currency:"USD"}; copies is decimal with integer validation. Output total is disclosed but its computation stays server-side. The table/flow extensions above share the same typed AST. Before implementation, turn these specifications into full strict-schema fixtures and verify every declared field; no runtime schema validator was installed in Phase 01.
