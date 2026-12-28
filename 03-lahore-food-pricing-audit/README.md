# Lahore Food Pricing & Evidence Audit

[Portfolio index](../README.md) · [Setup](docs/SETUP.md) · [Tests and evidence](docs/TEST_RESULTS.md)

A Power BI report on what five Lahore fast-food brands charge, built with **Python, PostgreSQL and Power BI**. It compares one similar meal across brands, checks whether combos save money, and shows what the data cannot prove.

![Basket and Deals page](media/02-basket-and-deals.png)

## Business problem

Fast-food menus are hard to compare. Some prices are fixed, some are only "starting from" prices, and a combo does not say what its parts cost separately. A simple average hides all of this and can point to the wrong brand.

A pricing or category analyst needs a fair comparison, and needs to know which numbers are safe to quote.

## What the data shows

Prices were captured from the brands' public websites on **26 December 2026**.

| Finding | Result |
|---|---|
| Prices collected | 410 from 5 brands |
| "Starting from" prices | 82 of 410 (20%); 44 of them are Cheezious |
| Best saving on a combo with confirmed contents | KFC Krunch Combo: Rs 620, against Rs 860 for the parts (28% less) |
| Other KFC combos with confirmed contents | 16% to 20% less than the parts |

**One chicken burger, plain fries and a soft drink, bought separately**

| Brand | Total (Rs) | Note |
|---|---:|---|
| Cheezious | 845 | Minimum: all three are starting prices |
| KFC | 1,150 | |
| Daily Deli | 1,230 | |
| OPTP | 1,260 | Minimum: fries are a starting price |
| Dominos | 1,280 | Burger includes cheese |

Sizes and recipes differ, so a lower total is not proof of better value. The items used are in [basket_items.csv](examples/basket_items.csv).

## How it works

```mermaid
flowchart LR
    A["Brand websites"] --> B["Python collectors"]
    B --> C["PostgreSQL: every capture kept"]
    C --> D["Review: approved and row count matches"]
    D --> E["Matched basket and combos"]
    E --> F["Power BI report"]
```

1. **Collect.** Playwright reads the public menu pages. If a site refuses access, the collector stops.
2. **Review.** A capture reaches the report only after a person approves it and its row count matches.
3. **Match.** Two small mapping files say which items are comparable and what each combo contains.
4. **Report.** Six pages: Executive Summary, Basket & Deals, Menu & Offers, Brand Detail, Data Audit and Decision Memo. Clicking a brand card filters the report.

## Rules that keep it honest

| Rule | Why |
|---|---|
| Starting prices are never treated as fixed prices | They can rise with size or options |
| Unknown tax stays unknown | None of the menus state whether tax is included |
| A basket total needs all three items | A missing item would make a brand look cheap |
| Combo contents are marked as stated or assumed | Only 5 of 19 combos have confirmed contents |
| Older captures are kept but not counted twice | History and current prices answer different questions |

## Limits

- One capture date. It does not show price changes over time.
- Menu prices only, not final bills. Delivery fees, service charges and Foodpanda prices are not included.
- Items are similar, not identical. Portions inside a combo may be smaller than those sold alone.
- Only Daily Deli and OPTP prices are tied to a named branch.
- Card offers come from public pages and need confirming with the bank.
- Some other brands' sites refused automated access. They were left out.

## Files

| Path | Contents |
|---|---|
| `collectors/` | Menu collectors and the database loader |
| `sql/` | Tables, review rules and reporting views, run in number order |
| `data/` | Card offers, tax rules, basket matches and combo matches |
| `powerbi/` | Power BI project: report pages, data model and measures as text files |
| `examples/` | Result tables with sources |
| `tests/` | 19 checks on the price rules, SQL and report files |
| `docs/` | Setup, test record and demo script |

The full collected menus are not published. The brand summary, basket and combo tables are.

## Next step

Repeat the capture weekly to show which prices move. This is planned, not built.

Author: [zayn563](https://github.com/zayn563). Independent portfolio project, not connected to any brand named here.
