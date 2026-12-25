# Feature hierarchy and release order

This is the scope decision for Project 01. Built functionality remains in the release. PDF/OCR and further product extensions are tracked separately so this project can finish.

Status meanings: **Built** = present in the import; **Observed** = visible in user-supplied local screenshots; **Pending acceptance** = implemented but not yet evidenced on the user's laptop; **Prepared** = file is ready, action not performed; **Deferred** = future scope.

## 1. Input and validation

| ID | Feature | Status | Scope |
|---|---|---|---|
| I01 | Browser upload of Sales and Finance XLSX files | Built + observed | Current release |
| I02 | Multiple files per source within one full snapshot | Built | Maximum 5 files and 500 nonblank rows per source |
| I03 | Required-column, identifier, amount, date and currency checks | Built | Agreed PKR invoice-header profile |
| I04 | Source filename, upload ID and physical Excel-row evidence | Built | Current release |
| I05 | Explicit reporting period and outlet/branch master checks | Built | Fixed demonstration profile |
| I06 | Seven daily files per source | Deferred | Increase limits and extend export file-register layout together |
| I07 | Expected submission/branch/day checklist | Deferred | Requires an agreed manifest; row presence alone is insufficient |
| I08 | Saved mappings for messy XLSX/CSV formats | Deferred | Follow-on normalization project |
| I09 | Known-layout digital invoice PDF capture | Deferred | Next weekly project candidate |
| I10 | Scanned PDFs, photos and handwriting | Deferred | Separate OCR scope and review requirements |

## 2. Invoice reconciliation

| ID | Feature | Status | Scope |
|---|---|---|---|
| R01 | Find IDs in both sources and IDs present in only one | Built + observed | Case-sensitive text keys |
| R02 | Compare net amounts and mapped attributes | Built + observed | PKR, zero tolerance |
| R03 | Detect relevant Finance posting timing differences | Built | Current release |
| R04 | Omit exact business-row copies within each source | Built | Never cross-source deduplication |
| R05 | Hold conflicting IDs and invalid cases outside amount comparison | Built | No arbitrary first match |
| R06 | Explain the signed amount difference using a bridge | Built + observed | A balanced bridge is an arithmetic check, not approval |
| R07 | Line-item aggregation, split postings, credit notes and FX | Deferred | New business profiles, not automatic extensions |

## 3. Investigation and correction tracking

| ID | Feature | Status | Scope |
|---|---|---|---|
| C01 | Persist case references, versions and source-run snapshots | Built + save/recheck observed | Local n8n Data Table |
| C02 | Record owner, reviewer, explanation and evidence reference | Built + C owner/status/reviewer observed | Names are manually entered |
| C03 | Review-status dropdown | Built | Open / In review / Correction requested / Awaiting recheck / Explained difference |
| C04 | Resolve only after a fresh valid matching reconciliation | Built + resolution count observed | No manual Resolved option |
| C05 | Preserve original and latest evidence and status events | Built + B original/latest evidence and history observed | Original 200/250; latest 250/250 |
| C06 | Reopen a returned discrepancy | Built + RUN-76 counts observed | Individual reopening event not shown |
| C07 | Keep disappearing invoices open | Built + RUN-80 absence safeguard observed | 1 current match; 3 saved cases open |
| C08 | Retain an explanation only while its business evidence is unchanged | Built; pending live acceptance | Scenarios 21 and 22 |
| C09 | Reject stale case reviews and detect observed store conflicts | Built; pending live acceptance | Single-user sequential operation |
| C10 | Scope cases by workspace, period and complete profile | Built | Workspace is a logical label, not a security boundary |
| C11 | Notifications, due dates, acknowledgements and authenticated approval | Deferred | No messages or approvals occur today |

## 4. Review and analytical outputs

| ID | Feature | Status | Scope |
|---|---|---|---|
| O01 | Result page, investigation cards and direct saved-log access | Built + observed | Local browser |
| O02 | Excel export with guarded XLOOKUP, COUNTIF/COUNTIFS and SUMIFS | Built + native Excel opening/summary observed | Six comparison sheets; package recalculation checks retained |
| O03 | Case/history/source CSV downloads | Built | Current release |
| O04 | Readable grouped workflow canvas | Implemented in portfolio copy | 30 processing nodes + 3 notes; logic unchanged |
| O07 | One-tab navigation, last saved action, status-based guidance and snapshot labels | Implemented + user confirms native flow works | Existing case data and business rules preserved |
| O05 | Manager workbench: new/resolved/reopened, owners, age and due dates | Deferred | Separate reporting extension after real use confirms requirements |
| O06 | Power BI/dashboard integration | Deferred | No dashboard dependency for this release |

## 5. Release and portfolio

| ID | Deliverable | Status | Completion requirement |
|---|---|---|---|
| P01 | 56 test XLSX files, two blank templates and expected results | Built | Included |
| P02 | Automated test reports | Built + portfolio rerun passed | 330 core/flow/saved-file/navigation checks rerun; 7 prior recalculation checks retained for unchanged workbook logic |
| P03 | Business case README, architecture and setup guide | Prepared | Included |
| P04 | Live acceptance log | Partly observed | Core flow evidenced; restart, raw backup and remaining manual edges recorded in docs/ACCEPTANCE.md |
| P05 | 60–90 second screen recording | Pending recording | Follow docs/DEMO_SCRIPT.md |
| P06 | GitHub folder structure and upload package | Prepared | Planned: zayn563/ba-automation-portfolio; authenticated publishing still required |
| P07 | LinkedIn post | Draft prepared | Add published repository URL and verified demo; not posted |

## Release order — finish Project 01

1. Keep the working reconciliation scope fixed. **Done: this hierarchy.**
2. Improve canvas navigation and create the portfolio folder. **Done in this package.**
3. Rerun the existing automated suites and inspect the package. **Done: all five portable suites passed; results in checks.**
4. Core case history, correction/recheck, absence safeguard and one-tab navigation are observed. **Confirm restart persistence and original backup integrity; keep unperformed manual edge checks disclosed.**
5. Record one demo and upload the repository. Publish the factual learning post with the real URL. **Publishing remains.**

Do not make PDF/OCR, an arbitrary-formula dropdown, a dashboard, email integration or multiuser storage a release requirement for Project 01.

## Next weekly projects

Portfolio update: Project 02 is now the CRM Pipeline & Handoff Investigation demo, documented in [its own folder](02-crm-pipeline-handoff-agent/README.md). The earlier follow-on ideas below remain proposals and are renumbered after CRM; they are not additional features of either implemented project.

| Order | Project | One-week demonstration outcome | Boundary |
|---|---|---|---|
| 03 | Digital invoice capture and validation | Extract one known digital PDF layout, review uncertain fields, export compatible invoice records | One invoice per PDF; PKR net basis; no scanned/handwritten support initially |
| 04 | Messy report normalization | Map two agreed source layouts to a standard invoice schema and explain rejected values | No automatic guesses for ambiguous dates or amounts |
| 05 | Weekly investigation workbench | Show agreed submission coverage and actionable case progress by owner/age | Due dates, completeness expectations and case-age definitions agreed first |

These are proposed future projects, not implemented features or promised release dates.
