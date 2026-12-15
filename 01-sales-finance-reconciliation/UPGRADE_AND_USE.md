# Guided navigation v2.1 — upgrade and user steps

This release fixes the tab proliferation and stale-page confusion reported during live use. It uses the same local Data Table, source schemas, reconciliation rules and case history as v2. Do not create or reimport the seed table.

## What changed

| Before | v2.1 |
|---|---|
| Each application link opens a new tab | Normal application links navigate within the current tab, including when n8n wraps HTML in an iframe |
| Every page looks like another saved log | Clear overview, Invoice C, and historical source-snapshot titles |
| Old report counts look like current state | Comparison reports explicitly identify their run and snapshot time |
| Review success is easy to miss | Confirmation names the invoice, saved status and owner |
| Users forget what they did | Last saved action and timestamp appear near the top |
| Users are unsure what to do next | Guidance depends on the current case status |
| A historical report links directly to an old review version | It opens the current case first; the review link then uses the latest version |
| Source evidence feels like a dead end | Source-run pages have a same-tab return to the selected invoice |

This is a sequence of server-rendered pages in one working tab, not a JavaScript single-page application. Refresh retrieves the latest saved state. Existing historical HTML documents are not retroactively updated.

## 1. Download the new import

Use **Reconciliation_Guided_Navigation_v2_1.json**, included in this package. Keep the existing workflow as a backup. The import has 30 processing nodes plus three visual notes, with the same connections.

## 2. Switch the published workflow

1. Open your n8n editor tab and the currently published **Sales–Finance Investigations v2 — Local Saved Log** workflow.
2. Open the workflow **⋯** menu and choose **Download** if you want a fresh backup of that import.
3. In the top-right header, open the dropdown beside **Published/Publish**, choose **Unpublish**, and confirm if prompted. On versions where it is in the workflow **⋯** menu, select **Unpublish** there. Keep the workflow; do not delete it.
4. Click **Personal** at the top left, then open **Workflows**.
5. Click **Create workflow** to open an empty editor.
6. Open its **⋯ → Import from File** and select **Reconciliation_Guided_Navigation_v2_1.json**.
7. Confirm the title is **Sales–Finance Investigations v2.1 — Guided Navigation**.
8. Save, then click **Publish**. If publishing reports a production-path conflict, check that the old v2 workflow is unpublished; the old and new versions intentionally use the same paths.

Keep this workflow in **Personal**, alongside the existing **Reconciliation_Investigation_Store_v2** table. Do not reimport the CSV or edit the payload. Your cases, owner assignments, original evidence and history are read from the same table.

## 3. Start with one working tab

1. Close only the old n8n result, saved-log and case-review tabs. Keep the n8n editor and your unrelated websites open.
2. Open a single new Chrome tab.
3. In its address bar enter:

```
http://localhost:5678/webhook/investigation-log-v2?Workspace=demo&Period%20start=2026-12-07&Period%20end=2026-12-13
```

4. Bookmark this investigations page. Start future actions here.
5. Confirm the page shows the selected workspace and period, **Last saved action**, current case counts and **What to do next**.

In the latest supplied screenshots, B was resolved and C was Correction requested with owner Demo Finance owner. Those should remain if no later data-changing action has occurred. Refreshing or installing the UI does not change them.

## 4. Open a case in the same tab

1. In **Saved cases**, find invoice **C**.
2. Click **Open case** in that row.
3. The same tab should now show **Invoice C**, its status, a breadcrumb and a next-action prompt.
4. Use **Back to all investigations** to return to the queue. Do not open the editor to navigate the app.

## 5. Update a case in the same tab

1. Open C again and click **Review / update this case**.
2. The review form should replace the page in the same tab. Keep the prefilled workspace, period, case reference and case version unchanged.
3. Keep **Owner = Demo Finance owner** and **Status = Correction requested** for a navigation-only acceptance update.
4. Enter your name in **Reviewer**.
5. Enter **Explanation = Confirmed that source-owner follow-up is still pending. Guided navigation acceptance checked.**
6. Enter **Evidence reference = Scenario 14 Sales export — invoice C**. Leave Corrected invoice ID blank.
7. Click **Save update and continue** once.
8. The same tab should display **Case update saved**, invoice C's status, the saved owner and its updated history. This adds a real review event but does not change source amounts or resolve the case.
9. Click **Back to all investigations**. The case list should reflect the new version. Counts remain 2 open / 1 resolved if the prior state was unchanged.

If a review is stale, the page shows **Update not saved** and **Reload current case before retrying**. Click that button and reopen the review from the fresh case. Do not change the version number by hand.

## 6. Recheck corrected reports

1. From the investigations page, click **Recheck corrected reports**.
2. The upload form opens in the same tab. Keep the workspace and period.
3. Choose the full current Sales and Finance source report sets in their corresponding fields.
4. Click **Reconcile and update saved log**.
5. The result page is labelled **Comparison snapshot**, with its run reference and creation time. Its counts describe that submission.
6. Download the Excel analysis if needed. Then click **Continue to latest investigations** to return to the authoritative saved-case view in the same tab.

For repeatable acceptance use scenario 14 when B should match; use 19 to test a returned discrepancy. Never mix scenario folders in a submission.

## 7. View historical evidence without losing the current case

1. Open a case.
2. Click **View original source run** or **View last available source run**.
3. The same tab shows **Historical source snapshot**. This is old comparison evidence, not current case status.
4. Click **Back to invoice C** (or the selected invoice) to return.

Downloads save files. Normal left-click navigation remains in the same working tab; explicitly using Ctrl-click or Open in new tab still follows normal browser behavior.

## Scope and verification

Reconciliation rules, storage schema, profile version, case identity, original evidence and write filters are unchanged. HTTP cache-prevention headers were added to the live investigations response. No insecure n8n sandbox bypass, external hosting, paid API or client-side state store is required.

The packaged checks validate generated link targets, context retention, last-action summaries, snapshot labels, error/success banners and the existing state transitions. Native n8n browser navigation still needs the local acceptance sequence above. A usable Chromium binary was not available in the packaging environment, so no live browser-click test is claimed.

Official references: [n8n publishing](https://support.n8n.io/article/understanding-workflow-publishing-in-n-8-n-2-0), [Respond to Webhook](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.respondtowebhook/), [HTML link targets](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a#target).
