# Build a custom tool

Choose **Create tool → Start from scratch**. Use **Quick unit price** for a single rate. The guided setup and templates are still available.

## Example • A wedding quote

1. Name the tool and choose **Price estimate or quotation**. Set the currency to PKR. The currency changes the display and does not convert prices.
2. Add a **Dropdown** called Event, with Walima and Nikah at zero. Add **Event date** and a Day or Evening dropdown. Dates start today in UTC and do not check venue availability.
3. Add **Number** called Guests. Keep it required. Set 150–800, whole numbers, unit price 0. The menu will supply the price.
4. Add **Pick one** called Menu. Set **Apply each option price** to **Per unit of Guests**. Add Classic at 1850, Gold at 2650 and Premium at 3900.
5. Add **Pick several** called Extras. Keep it optional and charge once per order. Add Decor at 75000, Sound at 25000 and Valet at 20000.
6. Name the fixed charge Hall hire and enter 150000. Choose whether to show the price breakdown. Create a private draft.
7. In Live preview enter 300 guests, Gold, and all three extras. Expect PKR 1,065,000. Remove Valet and expect PKR 1,045,000. Test 149 guests and a past date. Neither should produce a valid quote.
8. In Appearance choose your branding and the contact method. Form submissions go to Leads. WhatsApp opens a prepared message for the customer to send. A click alone does not create a lead. Short free-text answers are excluded from the direct message.
9. Save changes, review the saved version, approve and publish when ready. Check your plan capacity first. Draft changes stay private until another version is published.

## Other examples

- **Flooring** • Ask for length and width as required numbers with decimals. Set the rate on width to 2.50 and multiply by length. Leave length at zero price. Width 1.25 and length 3 plus a fixed charge of 10 gives 19.38.
- **Minimum order** • Choose Eligibility check. Name the first number Seats, set a cutoff of 10, and describe both results. Nine is below the minimum. Ten qualifies.
- **Package recommendation** • Choose a required number such as Budget and set a cutoff. Customers get one of two explanations. Other questions collect context. They do not participate in the decision.

## Contract and limits

Blank widgets opt in through the optional manual object in the existing versioned configuration. No migration, new route, or package. Store stable question and option IDs. Display labels come from the version used by the customer, including in lead details. Price lines round half up to two decimal places before addition. A required number may multiply another answer's charge. It references the raw answer, never a computed total. No free-form expressions or nested decision logic in this editor.

Up to 30 questions and 20 choices per question. Numeric answers are nonnegative up to one million, whole numbers or two decimals. The editor caps the serialized draft at 210,000 bytes to leave room for preview inputs. Rates and the fixed charge are limited to 100 million each. The sum of all potential charges at maximum quantities must not exceed 100 billion. Prices and configuration must be reviewed by the business before use.

## Verification and release

- API tests cover field and choice validation, dates, boundaries, sample parity, decision cutoffs, duplicate answers, old revisions, approval, publication, server recalculation and lead details. Persistence in these tests is in memory.
- The browser test uses intercepted API replies and the application schema and calculation function. Check the editor, narrow viewport, failed save response recovery, reopening, private and public totals and contact form. Use a running local Studio with MANUAL_STUDIO_ORIGIN or the configured Playwright server.
- Before releasing, exercise a real isolated database with two workspaces, concurrent saves, a slow network, plan limits, keyboard and screen reader navigation, and delivery on a phone. Measure performance on the target deployment. These checks are separate from local automated coverage.
- Release the API before Studio. For rollback, hide the creation entry first and keep manual evaluation available for saved versions. Unpublish affected tools before removing server support. Preserve drafts and version history.
