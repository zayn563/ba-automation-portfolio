# Release candidate status — Project 01

The feature scope is frozen. Remaining work is release evidence and publication, not another feature expansion.

## Implemented

XLSX intake and validation; guarded invoice matching; exact-copy/conflicting-key handling; amount/attribute/timing/missing-source findings; amount bridge; saved investigation cases; manual owner/reviewer/status updates; original/latest evidence; correction rechecks; reopening and absence handling; Excel and CSV outputs; one-tab guided navigation with last-action and snapshot labels.

## Live observations supplied by the user

| Evidence | What it establishes |
|---|---|
| Initial equal-total run | 600/600 can contain three invoice discrepancies |
| B detail and history | Original 200/250 and corrected 250/250 retained; system-created and matched-recheck events visible |
| C review and overview | Owner Demo Finance owner, Correction requested, reviewer zayn and latest saved action visible |
| v2.1 navigation report | User confirms no new tabs; review and overview are easy to navigate |
| RUN-76 | 1 matched / 3 current exceptions; saved cases 3 open / 0 resolved |
| RUN-77 | 4 matched / 0 current exceptions; saved cases 0 open / 3 resolved |
| RUN-80 | Current invoice matches, but absent historical cases correctly remain actionable: 3 open / 0 resolved |
| Native Excel screenshot | Download opens and shows expected 4 matched / 0 exceptions summary; not proof of all native recalculation paths |

Only run references and synthetic result descriptions are recorded here. Signed waiting-page URLs and personal browser screenshots are not bundled.

## Automated evidence

330 automated checks passed for v2.1. Seven prior workbook recalculation checks are retained for unchanged export logic. Simulated storage and generated-HTML checks are distinguished from the live observations above. Repository CI has not yet run on GitHub.

## Pending before the public demonstration

1. Confirm restart persistence if not already performed.
2. Preserve and validate the original Data Table backup CSV. Do not use an Excel-resaved copy as a trusted backup.
3. Prepare a clean synthetic demonstration workspace and record 60–90 seconds.
4. Connect the intended GitHub account, publish the prepared repository, and add its real URL to the post.
5. Publish the factual learning post, disclosing remaining limits and unperformed manual edge checks.

Other manual edge checks remain honestly marked in ACCEPTANCE.md. PDF/OCR, arbitrary mapping, notifications and multiuser/production deployment are deferred. No measured time-saving claim has been established.
