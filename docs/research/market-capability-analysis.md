# Market capability analysis

Status: proposed; owner approval pending. Research date: 2026-12-18. Specifications only.

## Evidence and limits
Public marketplace search found offers for pricing, quote, cleaning/moving, product configuration and Excel-to-web calculators on [Fiverr quote calculator listings](https://www.fiverr.com/gigs/quote-calculator), and mortgage/amortization work on [Fiverr mortgage listings](https://www.fiverr.com/gigs/mortgage-calculator). These are seller offers, not verified completed purchases or a demand estimate.

Two accessible Upwork search results offered [interactive pricing calculators](https://www.upwork.com/services/product/development-it-a-custom-quote-calculator-built-around-your-pricing-rules-2115065241228922065) and [tested website quotation calculators](https://www.upwork.com/services/product/development-it-a-tested-pricing-or-quote-calculator-for-your-website-2130367573458784923). Their descriptions emphasize supplied pricing rules, responsive output and testing; integration and lead capture scope differs. Search excerpts were available; no buyer interviews, contract records or sales data were accessed. Searches for buyer job postings did not yield reliable usable evidence. No search volume, market size or revenue inference is justified.

Competitor documentation establishes that calculator/form/quiz functionality is already offered. BuildKit's hypothesis is that guided discovery, auditable document-derived rates and explicit approval can reduce authoring mistakes. Validate with 8–12 business interviews and at least 3 rate-card walkthroughs per proposed launch industry; those counts are a research plan, not completed research.

## Capability map
Risk classes: C commercial correctness; F financial/tax implications; S physical/health safety; P privacy/fairness. These are review categories, not jurisdiction-specific legal conclusions. All domain-specific rules need a named business/domain reviewer and dated fixtures. No regulated advice product is proposed for MVP.

| Capability | Reusable patterns | Accuracy/safety requirements | Stage / evidence |
| --- | --- | --- | --- |
| Financial calculators | arithmetic, schedules | F: declared conventions and independent examples | Later; marketplace category observed |
| Mortgage / EMI | compound, schedule | F: rate periods, fees, zero-interest branch | Later; mortgage listings |
| Loan amortization | recurrence | F: final balance correction and payment dates | Later; mortgage listings |
| Compound interest | power, recurrence | F: compounding frequency and cash-flow timing | Later; product hypothesis |
| Business pricing | lookup, per-unit | C: approved private rates, quote expiry | MVP; quote listings |
| Margin / markup | percent, inverse | C: distinguish denominator and impossible margin | MVP; hypothesis |
| ROI / savings | compare, percent | F/C: baseline assumptions and zero denominator | MVP basic; competitor examples |
| Tax / progressive slabs | slabs | F: jurisdiction, effective dates and expert approval | Later; hypothesis |
| Construction materials | dimensions, ceiling | S/C: units, waste allowance, non-structural scope | Later; hypothesis |
| Engineering | scientific | S: validated units and domain constraints | Deferred; hypothesis |
| Health / fitness | weighted/scientific | S/P: no diagnostic/clinical claims, sensitive data | Deferred; hypothesis |
| Real estate | finance, lookup | F: assumptions and market date | Later; mortgage evidence |
| E-commerce pricing | tiers, options | C: tax/shipping exclusions explicit | MVP basic; offers observed |
| Shipping / logistics | matrix, dimensions | C: volumetric rules and service exclusions | MVP static; competitor example |
| Event quotations | packages, per-unit | C: availability excluded; approved terms | MVP; quotation hypothesis |
| Product configurators | constraints, lookup | C/S: incompatible combination rejection | MVP simple; offers observed |
| Recommendations | weighted, filter | P/S: explain ranking, domain review | MVP non-sensitive; competitor evidence |
| Eligibility | decisions | P/F: fairness review and appeal; no binding regulated decision | Later; hypothesis |
| Comparison | scenarios | C/F: comparable assumptions | MVP simple; hypothesis |
| Interactive quizzes | scoring | P: consent and non-sensitive questions | MVP; competitor evidence |
| Multi-step quotes | branching, aggregation | C: stale/hidden answers and summary review | MVP; quotation offers |
| Scenario simulations | repeated evaluation | F/S: bounded deterministic scenarios | Later; hypothesis |
| Reverse calculators | inverse/solver | C/F: feasibility and convergence | Later; hypothesis |
| Unit conversion | dimensions | S: approved conversions, affine temperatures | Later; hypothesis |
| Date / time | calendars | C: timezone, DST, inclusive dates | Later; hypothesis |
| External-data calculations | snapshot lookup | F/C: source license, timestamp, expiry | Later; hypothesis |

MVP prioritization is an engineering hypothesis: start printing quotes, event packages, static shipping, simple product configuration and weighted non-sensitive quizzes. Avoid selling financial/medical/structural correctness before specialist review.
