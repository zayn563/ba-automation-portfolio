# BA Automation Portfolio

A weekly portfolio of small, reproducible workflows for business analysts. Each project starts with a business problem, implements a bounded workflow, includes synthetic test data, and documents what still requires human review.

GitHub account: [zayn563](https://github.com/zayn563). Intended repository: **ba-automation-portfolio**. This source package is prepared for public publication; see [the Windows publishing guide](publishing/GITHUB_WINDOWS_STEPS.md).

## Projects

| Project | Business problem | Implementation | Evidence |
|---|---|---|---|
| [01 · Sales–Finance Reconciliation](01-sales-finance-reconciliation/README.md) | Invoice disagreements can be hidden by equal totals, and correction follow-up can lose its evidence | Local n8n workflow; validation, invoice matching, saved investigations and correction rechecks | 56 synthetic source workbooks; automated checks; live acceptance checklist |

Project 01 uses deterministic business rules. LLMs, PDF extraction and OCR are not implemented in this release.

## How to explore a project

Open its README for the business case, example result, setup instructions, architecture, tests and limitations. Each folder includes the complete importable workflow and its source references.

## Skills demonstrated

Business requirements and scope definition; data validation and reconciliation rules; exception investigation; human review and correction tracking; JavaScript workflow logic; Excel outputs; scenario-based testing; and evidence-led documentation.

## Weekly delivery rule

One business problem and one demonstrable outcome per week. Freeze the required features before polishing the portfolio. Put additional ideas in the roadmap rather than extending the current project indefinitely.

See [feature hierarchy and release order](FEATURE_HIERARCHY.md), [weekly delivery template](PROJECT_TEMPLATE.md), and [publishing instructions](PUBLISHING.md).

## Portfolio structure

| Path | Contents |
|---|---|
| 01-sales-finance-reconciliation | Workflow, case study, setup, synthetic inputs, source, tests and sample outputs |
| publishing | Recording plan, screenshot checklist, LinkedIn copy, Windows GitHub commands and release notes |
| .github/workflows | Optional automated repository checks |

## Attribution

Repository organization is inspired by [Mostafa Arafa's n8n workflow portfolio](https://github.com/mostafa7arafa/n8n-workflow-portfolio). This project's implementation, test data and documentation were developed for the Sales–Finance reconciliation use case; the reference repository's workflow and README text were not copied.
