# Product workflow pilot

## Owner walkthrough

Use a test workspace and matching API and Studio builds. Start in My tools → Template library. Search for wedding, open Noor Marquee and try the sample. The venue and prices are fictional. Create a private draft to customise it. Replace the name under Manage tool. In Fields, edit the hall charge and individual menu and extra rates. Save before leaving.

For a file import, download the sample CSV from Fields. Keep the item names and edit the amounts. Open Upload a menu or rate card, import the file, inspect each extracted unit and amount, select the draft and confirm. Match menu rows per guest and extras per event. Set the hall charge separately. This copies rates once, without currency conversion. An ordinary per-unit tool takes one reviewed rate. For linked business details use Settings → Business and review the affected drafts separately.

In Appearance, enable enquiries and enter the venue's own WhatsApp number with country code. Save changes and use Live preview. In staging, approve the exact saved version and publish. Reopen Share & embed to retrieve the public URL. For an embed, allow the precise HTTPS website origin. Confirm the URL and embed show the same version. An import or a new draft must leave the old price live until a new version is approved and published.

Choose Walima, a future date, Evening, 300 guests and Gold. Expect Rs. 795,000 for the menu, Rs. 150,000 hall hire, Rs. 75,000 decor, Rs. 25,000 sound and Rs. 20,000 valet. Total Rs. 1,065,000 or Rs. 3,550 per guest. No taxes, payment, booking or availability assurance. After consent, submit a synthetic enquiry. Confirm the receipt in Leads before opening WhatsApp. The customer chooses whether to send the prepared message. Closing WhatsApp must leave the stored enquiry intact. Avoid contacting real numbers during rehearsal.

## Contracts and rollout

- Apply apps/api/prisma/migrations/0023_lead_outcome/migration.sql through the normal migration process before deploying the API. It adds one nullable text column. Older rows require no backfill. Roll back application code first and retain the column and stored outcomes. Do not drop customer records. No live migration was run here.
- New recommendations and eligibility checks carry results.kind. Interpret the returned decision label and reason instead of the numeric placeholder total. Stored leads and receipts expose outcome. An absent outcome with total zero is a genuine free estimate. Older decision snapshots without this marker and illustrative solar examples remain blocked for new release. Do not silently change old links.
- Wedding configs carry wedding=true, PKR, the original event field IDs and per-option prices. The server checks the date in Asia/Karachi, 150–800 whole guests, eligible options and duplicate extras. Published and simulated calculations use the chosen menu price per guest and each extra once. Customer notes are optional. No customer data goes to an AI provider in the quote path.
- Review output with a second workspace and a read-only account. Try an unavailable provider, credit exhaustion, repeated clicks, abandoned upload and a concurrent draft edit. Verify consent before each AI call, review the proposed questions and prices, discard, and complete the same task without AI. Never publish automatically.
- Compare Leads per view on Overview with submissions per start in Leads using the same date window. Missing geolocation stays unknown. Delivery and contact-channel failures must not erase an enquiry.

## Decisions and evidence still required

Keep sample-first creation and manual save. Keep AI optional. Compare time, help requests, rate accuracy, credits charged and completion against the manual path. Defer any removal of advanced tools until observed use and owner feedback are available. Keep solar private pending installer review. Banner, buffet, gifts and painting are candidate jobs from the blueprint. Do not treat sample prices as approved business rates or these candidates as validated demand.

Use the [pilot gates](p0-pilot.md) for assisted and manual trials. Record elapsed time to wedding estimate on real phones (target under two minutes), browser, role, input, expected and actual price, and any help needed. Verify keyboard, dark and light themes, screen reader errors, double submit, withdrawn consent, database persistence, old links, failed integrations and rollback. Stop on an incorrect public price, lost edits, duplicate charge or cross-tenant exposure. The isolated mobile test uses the real evaluator with a local browser route. It does not prove a production deployment or message delivery.