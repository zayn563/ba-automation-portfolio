# Setup

Needs Windows, Python 3.12 or later, PostgreSQL 16 or later and Power BI Desktop. All are free.

Run these in PowerShell from this project folder.

## 1. Python

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r collectors\requirements.txt
.\.venv\Scripts\python.exe -m playwright install chromium
```

## 2. Database

In pgAdmin, create an empty database named `lahore_food_pricing`. Then:

```powershell
$env:PGHOST = "localhost"; $env:PGUSER = "postgres"; $env:PGDATABASE = "lahore_food_pricing"
$secure = Read-Host "PostgreSQL password" -AsSecureString
$env:PGPASSWORD = [System.Net.NetworkCredential]::new("", $secure).Password
.\.venv\Scripts\python.exe load_reference_data.py
```

Expected: 7 offers, 2 tax rules, 20 basket matches and 19 combo matches.

## 3. Collect and load menus

Check each site's terms before collecting. If a site refuses access, stop.

```powershell
.\.venv\Scripts\python.exe collectors\collect_menus.py --headed
.\.venv\Scripts\python.exe collectors\load_data.py --data-dir output\YOUR_RUN_FOLDER
```

`collect_remaining_brands.py` covers Daily Deli, OPTP and Dominos.

## 4. Approve a capture

Check the rows first. Then run this in pgAdmin for each brand, using your own run ID and the row count you checked:

```sql
INSERT INTO food_pricing.menu_snapshot_reviews
VALUES ('YOUR_RUN_ID', 'KFC', 78, true, 'Checked against the website', now());
```

Captures that are not approved stay in history and out of the report.

## 5. Open the report

Open `powerbi\Lahore_Food_Pricing.pbip`, enter your PostgreSQL login if asked, and click **Refresh**. The report is blank until it is refreshed.

In Power BI Desktop, brand cards need a normal click. Page buttons and **Show all** need Ctrl+click.

If a basket total is missing, an item was renamed on the website. Update `data\basket_map.csv` and run step 2 again.
