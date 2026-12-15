# Project 01 — Sales–Finance Reconciliation v2.1

Two source reports can total PKR 600 while three invoice discrepancies remain. This local n8n workflow identifies the disagreements, saves investigation follow-up and checks corrected reports against the original cases.

## Included behavior

- Sales/Finance XLSX intake, configured validation and invoice-header reconciliation.
- Amount differences, missing-source findings, guarded duplicate/ambiguous handling and an amount bridge.
- Saved cases with owner, reviewer, explanation, original/latest evidence and event history.
- Fresh-evidence resolution; reopening when discrepancies return or evidence disappears.
- Same-tab guided navigation, saved-action confirmations and explicit historical snapshot labels.
- Six-sheet Excel reconciliation and current-exception, saved-case, history and source CSV downloads.

## Reproduce it

Import the workflow JSON in 01-sales-finance-reconciliation, initialize the empty Data Table once on a new installation, and follow the project setup guide. Existing users keep their used table. The package includes 56 synthetic source XLSX files, two blank templates, examples, source references and test suites.

## Evidence and limits

330 portable checks passed during packaging. Seven prior workbook recalculation checks are retained for unchanged export logic. User screenshots show B's original/corrected evidence, C's reviewer updates, returned discrepancies, the 4-match/3-resolved result and the absence safeguard. The user confirms the one-tab navigation works. Latest CSV screenshots show saved-case records and corresponding returned/matched/absent events.

GitHub Actions is included but is only a verified GitHub pass after the actual remote run succeeds. Raw backup restoration, restart persistence and remaining unperformed manual edge checks are not independently established by packaging; see docs/ACCEPTANCE.md. Desktop Excel opening/summary counts were observed separately from automated workbook checks.

This is a local, single-user, rules-based prototype using synthetic PKR net-invoice data. PDF/OCR, arbitrary spreadsheet mapping, automatic notifications, authenticated approvals and production multiuser deployment are outside this release. It does not certify source completeness or correct a financial system. No percentage time-saving claim has been measured.
