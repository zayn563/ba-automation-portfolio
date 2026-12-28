# Test record

| Check | How | Result |
|---|---|---|
| Price rules, SQL and report files | 19 automated tests with made-up prices, PostgreSQL 16 | Passed 28 Dec 2026 |
| Basket and combo matching | Run on the author's database | 20 of 20 and 19 of 19 matched |
| Rows in the report | Same run | 410 current rows; history not double counted |
| Report opens, refreshes and filters | Power BI Desktop | Seen working by the author in the build before this one |
| Price shown on each brand card | Power BI Desktop | Pending: added in the published build |
| Full setup on a new computer | Following SETUP.md | Pending |

## Run the tests

Use an empty database. The SQL tests skip themselves if the project is already installed there, and they undo their changes.

```text
pip install "psycopg[binary]"
python -m unittest discover -s tests
```

The tests do not open Power BI and do not visit any website.
