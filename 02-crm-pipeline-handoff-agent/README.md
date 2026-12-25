# CRM Pipeline & Handoff Investigation Agent

[Portfolio index](../README.md) · [Setup](docs/SETUP.md) · [Tests and evidence](docs/TEST_RESULTS.md) · [Publication review](docs/PUBLICATION_REVIEW.md)

A read-only Sales Operations assistant built with **HubSpot, self-hosted n8n, JavaScript and Groq**. It identifies pipeline exceptions, tracks source-backed corrections and prepares a concise HTML brief and Excel action list.

## Business problem

Missing deal owners, outdated close dates, absent commercial values and stale contact records make follow-up difficult. Closed Won also does not establish that an onboarding team has received a complete handoff.

This workflow gives a reviewer an evidence-based action queue and distinguishes a corrected finding from one that simply disappeared. Business rules determine the findings; AI supports investigation for one selected deal.

## Demonstrated result

The reviewed [Run 170 HTML](examples/CRM_Brief_Run_170.html) and [Excel action list](examples/CRM_Action_List_Run_170.xlsx) agree:

| Measure | Result |
|---|---:|
| Deals received | 18 |
| Flagged deals / open findings | 2 / 2 |
| Review cases | 0 |
| Passing Closed Won handoffs | 4 |
| Closed Lost deals skipped | 1 |

The remaining findings are **DEMO-02: missing sales owner** and **DEMO-03: overdue close date**. DEMO-06 and DEMO-16 were corrected earlier and remain clear; Run 170 does not count them as newly cleared again. Selected DEMO-16 requires no corrective action under the configured checks. Its original fixture name, “Missing Handoff,” describes the earlier test condition.

These are synthetic demonstration records. No time-saving or revenue-recovery result has been measured. Download the HTML file and open it in a browser; GitHub's source view does not render the report. Excel is a native XLSX with wrapping, filters and frozen header/Deal column. VS Code is not required to read either report.

## Five configured rules

| Rule | Scope | Finding condition |
|---|---|---|
| R1: Missing Owner | Mapped open stage: Qualified To Buy | Sales owner is blank. |
| R2: Overdue Close Date | Mapped open stage: Qualified To Buy | Valid close date is before evaluation; due today passes. |
| R3: Required Amount | Qualified To Buy | Amount is missing, malformed, zero or negative. |
| R4: Stale Customer Activity | Mapped open stage: Qualified To Buy | Last recorded contact is older than 14 calendar days. If blank, creation age greater than 14 days fails; otherwise it is a no-contact grace period. |
| R5: Closed Won Handoff | Closed Won | Missing/invalid onboarding email or kickoff date, summary shorter than 30 characters, or acceptance not recorded under the configured policy. |

R1–R4 exclude closed deals; Closed Lost is skipped. Unmapped stages and unavailable required properties require review. R5 emits one finding per deal, with its individual gaps listed. Accepted alone cannot bypass incomplete fields.

The grace period is not customer engagement. A deal edit is not customer contact. Email syntax is not identity verification, and CRM acceptance is not proof of authorized approval or completed delivery. Handoff summary quality and kickoff timing SLAs are outside this rule.

## How it works

```mermaid
flowchart TD
    A["HubSpot search and read guards"] --> B["Normalize and apply five rules"]
    B --> C["Snapshot and resolution tracking"]
    B --> D["Detailed brief and diagnostics"]
    C --> E["Selected-deal evidence tool"]
    E --> F["Groq Agent and response validation"]
    F --> G["HTML brief and formatted XLSX"]
```

There are **29 nodes and 17 extracted JavaScript files**, including the evidence Code Tool. The code files match the workflow's code strings exactly.

Resolution tracking uses deal ID + rule ID. It records baseline/open/new findings, verifies rule-specific clearance, avoids repeat-clearance credit and detects reopening. Missing deals, changed applicability and missing pass evidence require review instead of automatic resolution.

The source guards check response status, execution identity, timestamps, available request metadata and completeness. They reject stale/reused input within their configured checks, not every possible cache or source-index delay.

## AI boundary

The model is `openai/gpt-oss-20b` through Groq, with temperature 0 and a 2,000-token response limit in this export. The sole tool, `read_crm_evidence`, reads the selected deal's current-execution snapshot; it does not perform another HubSpot request.

Validation checks tool provenance, identity, evidence receipt, rule IDs and response structure, with limited language-review checks. Factual summaries come from deterministic evidence. Clean cases emit a rule-based outcome without invented corrective options; the original model answer is retained separately.

AI recommendations remain unapproved. Validation does not certify every sentence. The workflow reads HubSpot and writes local n8n tracking/history and report files; it does not update CRM records or send messages.

## Run the workflow

1. Download [CRM_Pipeline_Handoff_Agent.json](workflows/CRM_Pipeline_Handoff_Agent.json) and import it as a separate n8n workflow.
2. Reconnect HubSpot **Header Auth** and Groq credentials. Create/select two separate empty Data Tables as described in [SETUP.md](docs/SETUP.md).
3. Check the selected `DEAL_ID`, required properties, pipeline/stage IDs and evaluation date. Run the entire workflow manually with source data unpinned.
4. Download the HTML and Excel outputs and compare their run IDs and action queues.

The working source was exported from the author's self-hosted instance, reported as n8n `3.5.6`. Native import of the sanitized package into a fresh instance is **pending user acceptance**. The workflow starts inactive and needs no production Publish action for manual execution.

**Fixed demo context:** evaluation `2026-12-21`, time zone `Asia/Karachi`. Current CRM properties are evaluated against that date; this is not a historical reconstruction. A new installation creates its own baseline, not the author's historical clearances.

## Files

| Path | Contents |
|---|---|
| `workflows/` | Reviewed n8n import |
| `code_reference/` | All 17 code strings extracted from that import |
| `prompts/` | Full system prompt, exact n8n expressions and tool description |
| `reference/` | Node inventory, HubSpot request and publication changes |
| `docs/` | Setup, acceptance, evidence, publication review and demo script |
| `examples/` | Reviewed Run 170 reports |
| `tests/` | Portable tests using mocked services and standard-library XLSX inspection |
| `media/` | Screenshot instructions; no demonstration screenshots are fabricated |

The portfolio update also adds a separate CRM GitHub Actions check and retains Project 01's check.

## Tests

With Node.js 22+ and Python 3 installed, run from this folder:

```text
npm test
```

No npm dependencies or pip packages are required. **104 named offline checks across eight suites passed locally** on Node 24.24.0 and Python 3.12.16. They cover wiring/source equality, rule boundaries, resolution lifecycle, AI validation, report reconciliation and native workbook settings. GitHub Actions uses Node 22/Python 3.12; its first run is still pending publication.

HTTP responses, Data Tables and model responses are mocked in these tests. They do not prove native n8n import, credential permissions, actual service behavior or every possible AI interpretation. See [the test record](docs/TEST_RESULTS.md).

## Cost and limits

The demonstrated setup uses HubSpot Free, self-hosted n8n and Groq's free plan within account limits. Local hardware, electricity, optional hosting and paid upgrades are separate. Free-plan limits/model availability may change.

Current scope is one configured pipeline, one complete page of up to 200 deals, one selected AI investigation per run and sequential executions. Empty/partial retrieval stops. Larger pipelines need pagination. State/history writes are not a cross-table transaction. Real-world root cause, customer response, actor authorization and completed onboarding remain unestablished.

## Next acceptance step

Import this package into a separate test copy, reconnect credentials and remap all three table selectors to two fresh tables. Verify one complete run and an unchanged repeat before marking native import accepted. Preserve the original workflow and its history. A short recorded demonstration and LinkedIn publication follow acceptance.

Author: [zayn563](https://github.com/zayn563). Independent synthetic portfolio demonstration; not an official HubSpot, n8n or Groq product.
