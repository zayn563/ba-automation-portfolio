# Sales–Finance Reconciliation and Investigation Tracking — Guided Navigation v2.1

**A local n8n workflow that finds invoice disagreements, saves investigation follow-up and verifies corrected reports.**

**New in v2.1:** application navigation stays in one working tab; the page identifies the last saved action, guides the next step, and distinguishes old comparison snapshots from current investigations. Existing users should follow [the upgrade instructions](UPGRADE_AND_USE.md). Their Data Table and case history are retained.

| | |
|---|---|
| Business user | BA, Sales Operations analyst or Finance Operations analyst |
| Input | Sales and Finance invoice-header XLSX exports |
| Output | Evidence-backed comparison, saved investigation log, Excel reconciliation and CSVs |
| Runtime | Local n8n 2.3+; no paid API or external database required |
| Method | Deterministic validation and matching; no LLM/OCR in this release |
| Import | [Reconciliation_Guided_Navigation_v2_1.json](Reconciliation_Guided_Navigation_v2_1.json) |

## Live demonstration

[Live demonstration gallery](media/README.md) · [Recording and screenshot plan](../publishing/RECORDING_AND_SCREENSHOTS.md) · [Releases and video downloads](https://github.com/zayn563/ba-automation-portfolio/releases)

The distributed starter package has no fabricated live media. Add the four screenshots from your local synthetic-data demonstration and run the media preparation helper before the first public push. The release link becomes available after publication; repository publication does not host the n8n application.

## Goal and purpose

Help a business analyst turn mismatched Sales and Finance exports into traceable investigation cases, record follow-up, and verify corrected evidence without losing the original finding.

## Tools used

| Tool | Role |
|---|---|
| n8n | Browser forms, orchestration, webhook views and local Data Table storage |
| JavaScript | Validation, comparison, status transitions and HTML/output generation |
| Excel / XLSX and CSV | Source reports, formula-based reconciliation workbook and evidence exports |
| Node.js / Python | Portable rule, workflow, navigation and saved-file checks |
| GitHub Actions | Repeat the five portable suites after a push or pull request |

## Business problem

A BA receives independently produced Sales and Finance exports. Matching the totals is not sufficient: one amount difference can cancel an invoice missing from each source. After finding issues, the BA also needs to retain the owner, explanation and original evidence while checking corrected files.

This workflow standardizes that repeated comparison and follow-up. It helps prepare an investigation list; it does not certify accounting truth, approve invoices or correct a source system.

## Example: equal totals conceal three cases

| Invoice | Sales | Finance | Initial finding |
|---|---:|---:|---|
| A | 100 | 100 | Matched |
| B | 200 | 250 | Amount difference |
| C | 300 | — | Not found in supplied Finance reports |
| D | — | 250 | Not found in supplied Sales reports |
| Total | 600 | 600 | Three exceptions despite equal totals |

After Sales B is corrected to 250 and the full reports are submitted again:

| Measure | Before | After |
|---|---:|---:|
| Matched invoice cases | 1 | 2 |
| Current comparison exceptions | 3 | 2 |
| Saved cases resolved by recheck | 0 | 1 |
| Comparable Sales / Finance | 600 / 600 | 650 / 600 |

B resolves while C and D remain open. The original B evidence remains saved. The signed bridge now explains **650 − 600 = 300 − 250 = 50**. These exception amounts are not automatically losses.

## Features

- Combine up to five XLSX files per source within a submitted full snapshot.
- Validate headers, IDs, amounts, dates, currency and the configured outlet master.
- Separate exact copies from conflicting keys; avoid selecting an arbitrary first match.
- Identify amount, attribute, timing and missing-source findings.
- Save cases, owner/reviewer inputs, explanations, versions and status history locally.
- Resolve only after a fresh valid matching comparison; reopen returned or absent evidence.
- Keep Explained difference separate from Matched and Resolved by recheck.
- Export a six-sheet workbook with native formulas, plus source/case/history CSVs.

## Architecture

```mermaid
flowchart TD
  U[Upload Sales and Finance] --> V[Validate and compare invoices]
  V -->|Usable comparison| S[Save cases and source snapshot]
  V -->|Blocked input| E[Show actionable file issues]
  S --> O[Report and Excel outputs]
  R[Review case form] --> C[Check case version and save review]
  C --> D[(Local n8n Data Table)]
  S --> D
  L[Open saved log] --> D
  D --> H[Case evidence and history]
```

The import contains 30 processing nodes and three visual notes. The top path folds onto a second row; notes identify upload, saved-log and review sections. Navigation and completion messages are updated; the business rules, store schema and URLs are unchanged from the working v2 release.

## Setup and first run

1. In the workflow's n8n project, create a Data Table from [the seed CSV](storage_setup/Reconciliation_Investigation_Store_v2.csv). Name it exactly **Reconciliation_Investigation_Store_v2**. Keep all five supplied columns as String. Import once only.
2. Import the workflow JSON above, save and publish it. Use the same n8n project as the table.
3. Open `http://localhost:5678/form/sales-finance-investigation-v2`.
4. Use workspace **demo**, period **2026-12-07 to 2026-12-13**. Upload the pair from [scenario 01](test_files/01_equal_totals_hidden_errors).
5. Open invoice B in the saved log, record its owner/explanation, then recheck with [scenario 14](test_files/14_B_corrected).

Expected: one resolved saved case, two still open. Every recheck requires the full current report set.

New installations: [setup and tests](docs/SETUP_AND_TESTS.md). Existing v2 installations: [upgrade and use](UPGRADE_AND_USE.md). Do not reimport the seed. Unpublish the old workflow before publishing this version with the same production paths.

## Tests and evidence

- 27 scenario folders containing **56 source XLSX files**, plus two blank templates.
- Current v2.1 package: **330 portable automated checks** passed across engine rules, case tracking, simulated storage, generated navigation and saved XLSX files. Seven earlier workbook recalculation checks are retained for unchanged export logic. GitHub CI results must be read from the actual repository run.
- User-supplied local screenshots demonstrate baseline saving, original/corrected B history, C's reviewer update, all-corrected results and reopening when invoices disappear. The user confirms one-tab navigation works. Restart persistence, backup integrity and remaining manual edge checks are distinguished in the [live acceptance record](docs/ACCEPTANCE.md) and [release status](docs/RELEASE_STATUS.md).
- Native desktop Excel and a full n8n instance are not run by the repository CI job. It runs Node rule/flow tests and Python ZIP/XML checks.

Developer commands from this project folder:

```bash
node tests/baseline_tests.mjs
node tests/tracking_tests.mjs
node tests/workflow_tests.mjs
node tests/navigation_tests.mjs
python3 tests/check_saved_files.py
```

No npm install is needed for those five suites. Run workflow_tests before navigation_tests because it produces the HTML/state fixtures. They regenerate synthetic examples and test receipts. The optional `verify_workbooks.mjs` requires the Artifact Tool library used during authoring and is not part of the portable CI checks. Native browser interaction is a separate local acceptance step.

## Sample outputs

- [Baseline Excel reconciliation](examples/Baseline_Reconciliation.xlsx)
- [Corrected-B Excel reconciliation](examples/B_Corrected_Reconciliation.xlsx)
- [Synthetic saved-log HTML](examples/Saved_Investigation_Log.html)

Example links refer to the synthetic `flow-demo` workspace from packaging; they do not represent cases already installed on a new user's machine.

## Business rules and limitations

- PKR net amounts, zero tolerance, invoice-header level; one unambiguous candidate per ID and source.
- Invoice IDs are case-sensitive text and assumed unique within the workspace/profile/period. Leading zeros must remain text.
- First worksheet, headings in row 1; ISO text dates. The demo master contains outlets O01–O04 across NORTH/SOUTH/EAST.
- Five files and 500 nonblank rows per source. Seven separate daily files require a future limit/export-layout change.
- Invalid or ambiguous cases are excluded from both comparable totals. All normalized source rows remain available.
- No append-to-week behavior, arbitrary file mapping, PDF/OCR, credit-note/FX policy, completeness certification or authenticated approvals.
- Reviewer names are manually entered. Owner assignment sends no notification.
- Local single-user sequential use; cases and source snapshots are held in one JSON store row with explicit capacity limits. Workspace labels do not provide access control.
- Original XLSX binaries and unmapped columns are not retained. Keep original documents locally.
- Editing the downloaded workbook recalculates supported formulas but does not rerun workflow classifications or update the saved log.

## Evaluation and next steps

Measure preparation time, false/missed exceptions, correction-recheck effort and evidence traceability against the existing Excel/Power Query process. No percentage time-saving or production-readiness claim has been established.

The [feature hierarchy](../FEATURE_HIERARCHY.md) separates built behavior, remaining acceptance and later projects. Project 01 is frozen for portfolio release; digital PDF capture is a follow-on project.

## Demo and portfolio references

Follow the [short demo script](docs/DEMO_SCRIPT.md) and [complete recording and screenshot guide](../publishing/RECORDING_AND_SCREENSHOTS.md). Repository structure is inspired by [Mostafa Arafa's workflow portfolio](https://github.com/mostafa7arafa/n8n-workflow-portfolio); its PDF workflow is a reference for presentation, not a dependency of this implementation.
