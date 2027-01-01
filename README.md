# BA Automation Portfolio

A weekly portfolio of small, reproducible projects for business and data analysts. Each project starts with a business problem, builds one bounded solution, includes test data, and documents what still requires human review. Projects 01 and 02 use synthetic data. Project 03 uses real public menu prices, and Project 04 uses a public order dataset.

GitHub account: [zayn563](https://github.com/zayn563). Each numbered folder is one project in this repository. For the CRM update, use [the Project 02 Windows guide](publishing/crm-pipeline-handoff-agent/GITHUB_WINDOWS_STEPS.md).

## Projects

| Project | Business problem | Implementation | Evidence |
|---|---|---|---|
| [01 · Sales–Finance Reconciliation](01-sales-finance-reconciliation/README.md) | Invoice disagreements can be hidden by equal totals, and correction follow-up can lose its evidence | Local n8n workflow; validation, invoice matching, saved investigations and correction rechecks | 56 synthetic source workbooks; automated checks; live acceptance checklist |
| [02 · CRM Pipeline & Handoff Investigation](02-crm-pipeline-handoff-agent/README.md) | Missing deal ownership, overdue dates and incomplete handoffs need a traceable human review queue | HubSpot read, five deterministic rules, resolution history and evidence-grounded Groq investigation | Reviewed HTML/XLSX reports; 104 offline checks; native publication-copy import acceptance pending |
| [03 · Lahore Food Pricing Audit](03-lahore-food-pricing-audit/README.md) | Fast-food menus mix fixed prices, "starting from" prices and combos, so brands are hard to compare fairly | Python collectors, PostgreSQL review rules and a six-page Power BI report | 410 public prices from five brands; 19 automated checks; report opened and refreshed in Power BI Desktop |
| [04 · Late Delivery Analysis](04-late-delivery-analysis/README.md) | Sellers and couriers blame each other for late parcels, so a manager cannot tell which fix to pay for | PostgreSQL cause rules, a four-page Power BI report and WhatsApp reminders in n8n | 96,446 real orders; 22 figures checked; 13 automated tests; UAT record with its failed test |

Project 01 uses deterministic business rules. LLMs, PDF extraction and OCR are not implemented in this release.

Project 02 uses AI for selected-deal investigation support after deterministic rules have produced findings. It does not update HubSpot or send notifications. Its setup and acceptance status are documented separately.

Project 03 uses no AI at run time. Prices were captured on 26 December 2026 and can change at any time.

Project 04 uses no AI at run time. Its reminders replay past days and go to one test phone.

## How to explore a project

Open a project's README for its business case, example result, setup, architecture, tests and limitations. Review the project's acceptance record before reproducing it; offline tests and native application acceptance are different evidence.

## Skills demonstrated

Business requirements, scope definition and user acceptance testing; web data collection; SQL modelling; Power BI and DAX; data validation and reconciliation rules; exception investigation; human review and correction tracking; JavaScript workflow logic; CRM integration; evidence-grounded AI support; readable HTML/Excel outputs; scenario-based testing; and evidence-led documentation.

## Weekly delivery rule

One business problem and one demonstrable outcome per week. Freeze the required features before polishing the portfolio. Put additional ideas in the roadmap rather than extending the current project indefinitely.

See [feature hierarchy and release order](FEATURE_HIERARCHY.md), [weekly delivery template](PROJECT_TEMPLATE.md), and [publishing instructions](PUBLISHING.md).

## Portfolio structure

| Path | Contents |
|---|---|
| 01-sales-finance-reconciliation | Workflow, case study, setup, synthetic inputs, source, tests and sample outputs |
| 02-crm-pipeline-handoff-agent | HubSpot workflow, code, prompts, source review, tests, setup and reviewed reports |
| 03-lahore-food-pricing-audit | Collectors, SQL, Power BI project, reference data, examples and tests |
| 04-late-delivery-analysis | SQL rules, Power BI project, n8n reminders, requirements, UAT and tests |
| publishing | Project-specific recording plans, GitHub commands and release/publication material |
| .github/workflows | Separate checks for each project |

## Attribution

Repository organization is inspired by [Mostafa Arafa's n8n workflow portfolio](https://github.com/mostafa7arafa/n8n-workflow-portfolio). This project's implementation, test data and documentation were developed for the Sales–Finance reconciliation use case; the reference repository's workflow and README text were not copied.
