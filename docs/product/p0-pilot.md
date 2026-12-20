# Print quote pilot

Use a disposable workspace on a local or staging database. Keep delivery workers and external integrations off. Run both apps from this checkout with matching non-production settings. See [environment map](../../apps/api/ENVIRONMENT.md). Start the API with **pnpm --filter @buildkit/api dev** and Studio with **pnpm dev:studio** in separate terminals.

## Owner rehearsal

1. Record the original number of tools and leads. From Overview choose Create tool. Search for flyers. Try Printing quote with 100 copies. Expect USD 30. Close it. No draft, lead or usage event should appear from the trial.
2. Open the same sample from My tools. Create one private draft. In Prices use 1 copy, 100 and 250. Expect $10.20, $30 and $60. Try zero, 1.5 and 5,001. Each must fail. Reset sample. Changing only the sample must leave Save disabled.
3. Change the copy price to $0.24. With 100 copies and a $10 fee expect $34. Discard and confirm $30 returns. Save at $0.20 and publish the first approved version on staging. Add only a controlled HTTPS site if testing embedding. Check the share link in a signed-out browser.
4. Change the rate to $0.24 again. Save and reload the draft. Expect $34 privately and $30 on the original public link. Check custom fields, style and rules survived. Review the new version, confirm the rates and update it. Check the same URL and permitted embed now show $34 with one publishing slot used.
5. Submit a synthetic enquiry twice by double-clicking. Look for one receipt and one matching lead. Open Leads, filter by the tool and confirm version, copy count, original total and breakdown. Restore the first approved version. Public total should return to $30 and the historical lead should stay $34.
6. Reopen Share & embed without republishing. Check link, QR and code. Unpublish the test tool and confirm the public link stops working.
7. Repeat the same print job through guided setup with USD and identical rates. Leave and resume setup. Compare the question, limits, fee and total. Check an older saved draft before and after opening without saving.

## Negative cases

- Another workspace and users without publish permission must not be able to release this version. Test an exhausted plan on a second draft and confirm the billing recovery route. Updating the existing live tool must still work.
- Try stale edits in two windows. Ensure the newer changes survive. Force a failed example request and retry. Check no outdated price is displayed.
- Solar, product finder and eligibility examples are private. Confirm new approval and publication are blocked. Check an already live version remains accessible.
- Repeat at phone width, keyboard only, and in dark mode. Record any clipped controls, confusing wording or blocked tasks.

## Decision record

Local automated checks use synthetic fixtures. An actual deployed baseline, database-backed CRM check, browser and embed rehearsal and observed user study remain separate gates. Record build, workspace role, device, task times, failures and assistance without customer data. Compare to the same tasks on 7a6d218. Require five of six owners to reach a correct tested draft within ten minutes unaided and five of six to recover the public link and lead. Three of three customers should explain the total. Stop for a wrong price, lost edit, duplicate enquiry, access leak or broken existing link. Keep the branch isolated until manual approval.
