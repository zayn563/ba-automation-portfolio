# BA Automation Portfolio

A weekly portfolio of small, reproducible workflows for business analysts. Each project starts with a business problem, implements a bounded workflow, includes synthetic test data, and documents what still requires human review.

GitHub account: [zayn563](https://github.com/zayn563). Each numbered folder is one project in this repository. For the CRM update, use [the Project 02 Windows guide](publishing/crm-pipeline-handoff-agent/GITHUB_WINDOWS_STEPS.md).

## Projects

| Project | Business problem | Implementation | Evidence |
|---|---|---|---|
| [01 · Sales–Finance Reconciliation](01-sales-finance-reconciliation/README.md) | Invoice disagreements can be hidden by equal totals, and correction follow-up can lose its evidence | Local n8n workflow; validation, invoice matching, saved investigations and correction rechecks | 56 synthetic source workbooks; automated checks; live acceptance checklist |
| [02 · CRM Pipeline & Handoff Investigation](02-crm-pipeline-handoff-agent/README.md) | Missing deal ownership, overdue dates and incomplete handoffs need a traceable human review queue | HubSpot read, five deterministic rules, resolution history and evidence-grounded Groq investigation | Reviewed HTML/XLSX reports; 104 offline checks; native publication-copy import acceptance pending |

Project 01 uses deterministic business rules. LLMs, PDF extraction and OCR are not implemented in this release.

Project 02 uses AI for selected-deal investigation support after deterministic rules have produced findings. It does not update HubSpot or send notifications. Its setup and acceptance status are documented separately.

## How to explore a project

Open a project's README for its business case, example result, setup, architecture, tests and limitations. Review the project's acceptance record before reproducing it; offline tests and native application acceptance are different evidence.

## Skills demonstrated

Business requirements and scope definition; data validation and reconciliation rules; exception investigation; human review and correction tracking; JavaScript workflow logic; CRM integration; evidence-grounded AI support; readable HTML/Excel outputs; scenario-based testing; and evidence-led documentation.

## Weekly delivery rule

One business problem and one demonstrable outcome per week. Freeze the required features before polishing the portfolio. Put additional ideas in the roadmap rather than extending the current project indefinitely.

See [feature hierarchy and release order](FEATURE_HIERARCHY.md), [weekly delivery template](PROJECT_TEMPLATE.md), and [publishing instructions](PUBLISHING.md).

## Portfolio structure

| Path | Contents |
|---|---|
| 01-sales-finance-reconciliation | Workflow, case study, setup, synthetic inputs, source, tests and sample outputs |
| 02-crm-pipeline-handoff-agent | HubSpot workflow, code, prompts, source review, tests, setup and reviewed reports |
| publishing | Project-specific recording plans, GitHub commands and release/publication material |
| .github/workflows | Separate reconciliation and CRM offline checks |

## Attribution

Repository organization is inspired by [Mostafa Arafa's n8n workflow portfolio](https://github.com/mostafa7arafa/n8n-workflow-portfolio). This project's implementation, test data and documentation were developed for the Sales–Finance reconciliation use case; the reference repository's workflow and README text were not copied.
