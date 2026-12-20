# BuildKit workflow review

Use a local test workspace with editing access. For publishing, use a disposable tool and a workspace with publish access and available capacity. No public release is needed to try a draft.

## First walkthrough

1. From Overview, choose Create tool. With zero tools, expect guided setup or resume. With existing tools, expect the scratch builder. On My tools, try the header and bottom card separately. Both offer Start from scratch and Choose a template. Escape should close the dialog without creating anything.
2. Start from scratch. Name a quote, choose PKR, add a Guests number and a Menu choice. Set the Gold option to 2,650 for each guest. Add a separate optional Sound system for 25,000 once. With 300 guests the total before any hall fee is 795,000, or 820,000 with sound. Change the quantity and verify sound is charged once. Save, reopen, and compare. Try a missing required answer and a quantity outside your limits.
3. Choose a template instead. Try Wedding Marquee with a future date and 300 guests. Check Classic 1,850, Gold 2,650 and Premium 3,900 per guest. For Gold with hall 150,000, decor 75,000, sound 25,000 and valet 20,000 expect Rs. 1,065,000. Remove valet and calculate again for Rs. 1,045,000. Check the same inputs in Live preview on mobile and desktop. A preview should never add a lead.
4. In a private draft, change a price. Save changes, then Save version & review or Review version. Check the private review link first. To release a test tool, approve the reviewed version, publish, then reopen Share & embed from My tools. Check the link in a signed-out window. Embedding requires an allowed website address. A later draft edit must leave public prices unchanged until approved and published again.
5. With form requests enabled, submit a test inquiry on the published tool. Filter Leads by that tool and check the receipt and quote. For WhatsApp, inspect the prepared message without sending it. Opening WhatsApp alone is not a form submission.

## Audit coverage and remaining checks

| Finding | What to verify | Scope |
| --- | --- | --- |
| Creation routes disagree | Compare Printing with 100 copies, 0.20 each and 10 setup across guided and library creation. Expect 30. Change the rate to 0.24 and recalculate for 34. | Original template parity tests cover a subset of journeys. |
| Solar becomes quantity pricing | Look for bill and backup questions. Try the solar package demo with 25,000 and no battery for 5 kW and Rs. 500,000. | The original estimator is for private review. Use the package demo for publication. |
| Budget treated as a price | Try Product finder with 99 and 100. Expect Essential then Premium. | Check the recommendation rather than a quoted budget. |
| Preview differs from live | Repeat step 3 against the same saved version and compare line items. | Automated examples do not certify every published configuration. |
| Complex calculator setup | Use step 2 without editing formulas. | Add another result supports up to ten ordered ranges. Check immediately below and at each cutoff. |
| AI editing | Try Describe your tool with AI when configured. | Open a saved tool → AI assistant. Answer required questions, review the example, try the change and undo it. A real provider requires configuration. Each generation and refinement requires credit consent. |
| Conversion rates | Compare Submissions per view for the same UTC days with All tools selected. | Both reports count submit events divided by view events. No views yields no ratio. Repeated submissions may exceed 100%. |
| Library descriptions | Compare sample results with listed examples before using a template. | 37 built-in entries, including the 28 cases below. Retired entries can be hidden. |

## Business examples

Search the library by the identifier below. Try the default answers before creating a private draft. All rates and policies are examples. Verify prices, capacity and exceptions with the business before publishing.

| Industry | First | Second | Third | Fourth |
| --- | --- | --- | --- | --- |
| Printing | copy-shop | box-order | vinyl-banner | label-stock |
| Events | hall-lighting | buffet-trays | venue-finder | booking-notice |
| Solar | solar-installation | panel-cleaning | service-routing | survey-ready |
| Logistics | parcel-express | freight-quote | delivery-choice | return-check |
| Retail | bulk-packing | gift-pack | model-finder | wholesale-order |
| Services | paint-labour | cleaning-hours | website-package | consultation |
| Other | workshop | rental | membership | custom-order |

In Business resources, download the sample CSV, upload it, review the single row and confirm. Library only must leave every tool unchanged. For a compatible per-unit draft, select the tool and verify its new version before publishing. A later import does not automatically change that draft.

For an example without a provider, open Describe a tool → Set up prices yourself. Enter a unit price of 0.20, a one-time fee of 10 and try 101 units. Discount after the first 100 to 0.15. Expect 25.15 for the entire order at the lower rate or 30.15 for just the extra units. Choose one before saving.

## Business resources review

- Try a single CSV by dropping it or using Choose file with the keyboard. Multiple files, empty files and unsupported types should explain how to retry. Confirm the new rates before using them.
- Try Printing, Catering or Cleaning. The button fills the description and moves focus to it. Replace the example rates. No proposal should run or use credits on selection.
- Check at 375, 768, 1024 and 1440 pixels in both themes. Check the focus outline, table headings and alert text.

Mobbin was unavailable. Design references were the [Carbon uploader](https://carbondesignsystem.com/components/file-uploader/usage/) for the drop area and file status and the [GOV.UK file upload](https://design-system.service.gov.uk/components/file-upload/) for the labelled file picker and error guidance.

## Release checks still needed

Repeat with a read-only account and a second workspace. Verify creation and publishing are denied without permission, and another workspace cannot open private drafts. Test simultaneous edits, quota exhaustion, interrupted saves and double clicks. Check keyboard focus, long translated labels, mobile widths and high contrast. Time a first-time business owner from creation through private review. Real publishing, external messaging and the ten-minute usability goal require separate confirmation.
