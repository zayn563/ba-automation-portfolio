# Tests and evidence

## Packaged source

The source is the user's exported CRM Agent - Week 1 workflow. The public import contains 29 nodes and 17 code strings. Tests verify the extracted JavaScript matches the published workflow byte for byte; all code strings and connections are unchanged from the source. Publication-only changes are listed in PUBLICATION_REVIEW.md.

## Local automated execution

**104 named offline checks across eight suites passed** during package preparation, using Node 24.24.0 and Python 3.12.16.

| Suite | Named checks | Focus |
|---|---:|---|
| workflow_tests.mjs | 8 | Wiring, source equality, ancestor references, public defaults and exports |
| rule_boundary_tests.mjs | 12 | Owner/date/amount/contact/handoff boundaries and review cases |
| resolution_tests.mjs | 21 | Baseline, correction, repeat/reopen/new cases, missing/scope/grace and source guards |
| ai_validation_tests.mjs | 28 | Tool wrappers/provenance, mismatches, review flags, clean cases and report integration |
| report_tests.mjs | 13 | Full action queue, clean selected case, review cases, escaping, run consistency and HTML truncation |
| excel_tests.mjs | 8 | Formatting payload, variable row counts, notices and invalid input |
| pipeline_tests.mjs | 8 | Actual exported code through a representative 4-to-2 correction, repeat/reopen, evidence tool, validator and reports |
| workbook_checks.py | 6 | Independent ZIP/XML, widths, wrapping, freezes, filters and literal text preservation |

Counts refer to named test groups, not code coverage or the number of individual assertions inside loops. The checked-in offline-test-summary.json records the local run. GitHub Actions is configured for Node 22/Python 3.12; its first run is pending a push/PR.

The Node harness executes the actual exported JavaScript with mocked n8n helpers, HTTP responses, storage input and model output. It does not connect to n8n, HubSpot or Groq. The independent XLSX reader uses only Python's standard library. No npm/pip dependencies are required.

Some regression fixtures intentionally begin with seven issues to exercise more transitions. The representative pipeline test starts with four and clears two. Neither fixture set claims to be a complete export of the author's 18 real demo source records.

## Observed author workflow history

| Execution | Supplied evidence |
|---|---|
| 148 | First baseline contained four findings: DEMO-02 R1, DEMO-03 R2, DEMO-06 R5 and DEMO-16 R5. |
| 149 | Two verified handoff clearances and two remaining findings; baseline retained. |
| Repeat test | User confirmed repeat behavior: unchanged clearances were not counted again. |
| 151 | DEMO-06 changed from Accepted to Ready and reopened; three current findings. |
| 162 | Two current findings; DEMO-06 and DEMO-16 remain clear. |
| 170 | Reviewed HTML/XLSX outputs agree on two action rows; selected DEMO-16 is a clean case. |

These are supplied author-run observations, separate from the package builder's offline tests.

## Run 170 report review

- Same run ID in both reports; HTML headline 18 received, two flagged, two findings and zero review cases.
- Both queues contain DEMO-03/R2 and DEMO-02/R1, with matching evidence, roles and proposed actions.
- Resolution section: zero newly cleared, zero reopened, two remain clear, zero require verification.
- Selected DEMO-16: no corrective action required under configured checks; completed onboarding delivery is not inferred.
- Evaluation remains fixed at 2026-12-21 in Asia/Karachi; the data-read timestamp is separately labelled.
- Native XLSX contains 11 columns, two finding rows, filter A1:K3 and frozen pane B2. Wrapping, header emphasis, row heights and widths are present. IDs remain text.

## Pending acceptance

Native import of the sanitized copy, real credential permissions, remapped table execution, live model responses and the first GitHub CI run require their own observation. Record these in ACCEPTANCE.md and the actual PR. No claim of independent production audit, complete test coverage, measured time savings or hosted application is made.
