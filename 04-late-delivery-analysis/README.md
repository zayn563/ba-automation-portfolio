# Late Delivery Analysis and Reminders

[Portfolio index](../README.md) · [Requirements](docs/Late_Delivery_Business_Requirements.docx) · [Recommendation](docs/Late_Delivery_Recommendation.docx) · [UAT](docs/Late_Delivery_UAT.xlsx)

Why do online orders arrive late, and which fix would help most? Built with **PostgreSQL, Power BI and n8n** on 96,446 real orders from Olist, a marketplace in Brazil.

![Overview page](media/01-overview.png)

## Business problem

When a parcel is late, the seller blames the courier and the courier blames the seller. An operations manager who can pay for only one fix needs to know where the time was lost, and what each fix would change.

The orders are real. The manager, the decision and the business case are invented for this project.

## What the data shows

| Finding | Result |
|---|---|
| Late orders | 6,533 of 96,446 (6.8%) |
| Time lost at the courier stage | 4,591 late orders (70%) |
| Worst route | São Paulo to Rio de Janeiro: 908 late at the courier stage |
| Average review | 2.27 for late orders, 4.29 for on-time orders. A link, not proof of cause |

| Fix | Late orders prevented | On-time rate after |
|---|---:|---:|
| Today | | 93.2% |
| Shorten the slowest 10% of trips on each route | 2,544 | 95.9% |
| Every seller meets the dispatch deadline | 812 | 94.1% |
| Extend promises that are too tight | 56 | 93.3% |

**Recommendation:** start with a 20-day delivery limit on São Paulo to Rio de Janeiro. In the past orders, that one route would have prevented 595 late orders. Distance does not explain the problem: Minas Gerais is further away, and its orders are late at the courier stage about a third as often.

## How it works

```mermaid
flowchart LR
    A["Olist order files"] --> B["PostgreSQL: one cause per late order"]
    B --> C["Power BI: causes, fixes, action list"]
    B --> D["n8n: who needs a message today?"]
    D --> E["WhatsApp: seller reminder, manager list"]
    E --> F["Message log: sent or failed"]
```

### One cause for every late order

| Cause | Rule | Late orders |
|---|---|---:|
| Courier stage | The seller was on time, and the courier had at least the usual trip time | 4,591 |
| Seller plus another cause | The seller was late, but the order would have been late anyway | 1,002 |
| Seller | Without the seller's delay, the order would have been on time | 812 |
| Promise too tight | The promised date gave the courier less than the usual trip time | 128 |

### Reminders on WhatsApp

- **Seller:** a message the day before the dispatch deadline, listing the orders not yet handed over.
- **Manager:** a list every Monday of sellers who handed over 10 or more orders late in the past week. Everyone else is handled by the automatic message.

Each run replays the next past day, because the orders are from 2016 to 2018. Every message goes to one test phone. Sent messages are never repeated, and failed ones are tried again.

<p><img src="media/06-whatsapp.png" alt="WhatsApp manager list and seller reminder" width="420"></p>

![n8n workflow](media/05-n8n-workflow.png)

## Report pages

**Causes**

![Causes page](media/02-causes.png)

**Compare fixes**

![Compare fixes page](media/03-compare-fixes.png)

**Action list**

![Action list page](media/04-action-list.png)

## Testing

| Check | Result |
|---|---|
| Figures in the requirements, compared with the full data | 22 of 22 match |
| Automated tests on made-up orders and the report and workflow files | 13 pass |
| User acceptance tests | 22 passed, 1 failed, 1 without an independent answer |

The acceptance tests were run by the analyst, not by an independent user. The failed test found that the explanation of the courier fix is too technical. The separate rule check of five orders was not done. The [UAT workbook](docs/Late_Delivery_UAT.xlsx) has every result, defect and change.

## Limits

- The estimates come from past orders. They are not a forecast.
- There are no costs in the data, so a cheaper fix could still be the better choice.
- The data shows where time was lost, not why. It has no riders and no scans between handover and delivery.
- The reminders show that the process works. They do not prove that it reduces late orders.
- The WhatsApp demo uses a shared test number. A real company needs its own approved number and the sellers' agreement.

## Run it yourself

You need PostgreSQL, Python 3.12, Power BI Desktop and, for the reminders, n8n.

1. Download the [Brazilian E-Commerce Public Dataset by Olist](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) from Kaggle. Keep the zip as it is.
2. Load and check the data. The password is asked for and never saved.

   ```
   pip install -r requirements.txt
   python load_data.py path/to/archive.zip
   ```

3. Open `powerbi/Late_Delivery_Analysis.pbip` and click **Refresh**.
4. For the reminders, run `sql/05_reminders.sql` once in the `olist_delivery` database, then import `n8n/late_delivery_reminders.json`. Choose your PostgreSQL credential, add a Header Auth credential named `X-API-Key` with a [Kapso](https://kapso.com) key, and type your test number in the Settings step.
5. For the route finding, run `python analysis/route_check.py path/to/archive.zip`.

## Files

| Path | Contents |
|---|---|
| `load_data.py`, `sql/` | Loads the data, applies the rules, checks the figures and prepares the reminders |
| `powerbi/` | Report pages, data model and measures as text files |
| `n8n/` | The reminder workflow, switched off and without credentials |
| `analysis/` | Distances and delivery limits for the worst routes |
| `docs/` | Requirements, process map, UAT and recommendation |
| `tests/` | 13 automated tests |

## Data source

Olist and André Sionek, *Brazilian E-Commerce Public Dataset by Olist*, Kaggle, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The raw files are not included here.
