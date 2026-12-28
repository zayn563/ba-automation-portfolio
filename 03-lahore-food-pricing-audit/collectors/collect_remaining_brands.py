import argparse
import csv
import datetime as dt
import json
import pathlib
import re
import time
import uuid
from decimal import Decimal
from load_data import MENU_FIELDS

BRANDS = {
    "Daily Deli": {
        "source_id": "S08",
        "url": "https://www.dailydelico.com/",
        "branch": "Daily Deli - Model Town",
        "proof": "Model Town",
    },
    "OPTP": {
        "source_id": "S09",
        "url": "https://www.optp.pk/",
        "branch": "OPTP Allama Iqbal Town",
        "proof": "Allama Iqbal Town",
    },
    "Dominos": {
        "source_id": "S10",
        "url": "https://www.dominos.com.pk/menu",
        "branch": None,
        "proof": None,
    },
}

EXTRACT = r"""() => Array.from(
 document.querySelectorAll('h3')
).map(h => {
 let p = h.parentElement;

 for (let i=0; i<7 && p; i++, p=p.parentElement) {
  const text = p.innerText || '';
  const prices = text.match(
    /\bRs\.?\s*[\d,]+(?:\.\d{1,2})?/ig
  ) || [];

  if (
    prices.length &&
    p.querySelectorAll('h3').length === 1
  ) {
   const name = h.innerText.trim();
   if (!name) return null;

   let category = '';
   let parent = p;

   for (
     let j=0;
     j<7 && parent;
     j++, parent=parent.parentElement
   ) {
    if (parent.querySelectorAll('h2').length === 1) {
     category = parent.querySelector('h2')
       .innerText.trim();
     break;
    }
   }

   return {
    name,
    prices,
    starting: /\bfrom\b|starting price|as low as/i.test(text),
    category,
    source_item_id: h.closest(
      '[id^="product-item-"]'
    )?.id || null
   };
  }
 }

 return null;
}).filter(Boolean)"""


class AccessBlocked(RuntimeError):
    pass


def check_access(page):
    body = page.locator("body").inner_text(
        timeout=10000
    )

    if re.search(
        r"confirm you are a human|"
        r"performing security verification|"
        r"verify.{0,30}(human|not a bot)|"
        r"access.{0,20}denied",
        body,
        re.I,
    ):
        raise AccessBlocked(
            "Website access/security verification; "
            "stopped without retry or bypass."
        )

    return body


def open_brand(page, brand, config):
    response = page.goto(
        config["url"],
        wait_until="domcontentloaded",
        timeout=60000,
    )

    if response is not None and response.status >= 400:
        error = f"HTTP {response.status}; collection stopped."

        if response.status in (401, 403, 429):
            raise AccessBlocked(error)

        raise RuntimeError(error)

    check_access(page)

    if not config["branch"]:
        return

    print(
        f"[{brand}] Selecting Lahore pickup: "
        f"{config['branch']}",
        flush=True,
    )

    page.get_by_text(
        "Pick-Up", exact=True
    ).click(timeout=45000)

    city = page.get_by_role("combobox").nth(0)
    city.click(timeout=30000)

    page.get_by_role(
        "option", name="Lahore", exact=True
    ).click(timeout=30000)

    branch = page.get_by_role("combobox").nth(1)
    branch.click(timeout=45000)

    page.get_by_role(
        "option",
        name=config["branch"],
        exact=True,
    ).click(timeout=30000)

    page.get_by_role(
        "button", name="Select", exact=True
    ).click(timeout=45000)

    page.wait_for_function(
        """(fragment) =>
            document.body.innerText.includes("Pick-Up from")
            && document.body.innerText.includes(fragment)
        """,
        arg=config["proof"],
        timeout=45000,
    )

    check_access(page)


def read_cards(page):
    start = time.monotonic()
    previous = None
    repeats = 0

    while time.monotonic() - start < 45:
        check_access(page)

        cards = page.evaluate(EXTRACT)
        signature = json.dumps(cards, sort_keys=True)

        repeats = repeats + 1 if signature == previous else 0
        previous = signature

        if (
            cards
            and repeats >= 3
            and time.monotonic() - start >= 5
        ):
            return cards

        page.wait_for_timeout(1000)

    raise RuntimeError(
        "No stable price-card set; see saved diagnostics."
    )


def make_rows(
    brand, config, cards, run_id, timestamp
):
    result = []

    for index, card in enumerate(cards, 1):
        if not card["name"].strip():
            raise ValueError("Missing item name.")

        values = set()

        for token in card["prices"]:
            match = re.fullmatch(
                r"Rs\.?\s*((?:\d{1,3}(?:,\d{3})+|\d+)"
                r"(?:\.\d{1,2})?)",
                token,
                re.I,
            )

            if not match:
                raise ValueError(
                    "Unrecognized displayed price: " + token
                )

            values.add(
                Decimal(match.group(1).replace(",", ""))
            )

        if len(values) != 1:
            raise ValueError(
                "Multiple distinct prices need review: "
                + card["name"]
            )

        price = values.pop()

        if not price.is_finite() or price <= 0:
            raise ValueError(
                "Invalid price: " + card["name"]
            )

        detail = json.dumps({
            "category": card["category"],
            "source_item_id": card["source_item_id"],
            "variant_scope": (
                "Menu-card price only; "
                "size/options not selected"
            ),
            "order_mode": (
                "Pickup"
                if config["branch"]
                else "Not selected"
            ),
        }, ensure_ascii=False)

        local_date = timestamp.astimezone(
            dt.timezone(dt.timedelta(hours=5))
        ).date().isoformat()

        row_values = [
            f"{brand.upper().replace(' ', '_')}_{index:04d}",
            run_id,
            brand,
            (
                "Direct website pickup"
                if config["branch"]
                else "Direct website"
            ),
            card["name"],
            re.sub(
                r"\s+", " ",
                card["name"].strip().lower()
            ),
            format(price, ".2f"),
            "Starting" if card["starting"] else "Listed",
            detail,
            config["branch"],
            (
                "Lahore pickup branch selected"
                if config["branch"]
                else "Location not selected"
            ),
            None,
            "Unknown",
            local_date,
            timestamp.isoformat(),
            config["source_id"],
            config["url"],
            "Partial",
            run_id,
        ]

        result.append(
            dict(zip(MENU_FIELDS, row_values))
        )

    return result


def collect(output, headed):
    from playwright.sync_api import sync_playwright

    run_id = (
        dt.datetime.now(dt.timezone.utc).strftime(
            "MENU_BATCH_%Y%m%dT%H%M%SZ_"
        )
        + uuid.uuid4().hex[:6]
    )

    folder = pathlib.Path(output) / run_id
    folder.mkdir(parents=True, exist_ok=False)

    rows = []
    results = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=not headed
        )

        try:
            for brand, config in BRANDS.items():
                print(
                    f"[{brand}] Starting collection...",
                    flush=True,
                )

                context = browser.new_context(
                    locale="en-PK",
                    timezone_id="Asia/Karachi",
                )

                page = context.new_page()

                try:
                    open_brand(page, brand, config)
                    cards = read_cards(page)

                    timestamp = dt.datetime.now(
                        dt.timezone.utc
                    )

                    # Validate the whole brand before
                    # adding any of its rows to the batch.
                    brand_rows = make_rows(
                        brand,
                        config,
                        cards,
                        run_id,
                        timestamp,
                    )

                    raw = {
                        "brand": brand,
                        "source_url": page.url,
                        "outlet": config["branch"],
                        "captured_at_utc":
                            timestamp.isoformat(),
                        "cards": cards,
                    }

                    raw_name = (
                        brand.lower().replace(" ", "_")
                        + "_raw.json"
                    )

                    (folder / raw_name).write_text(
                        json.dumps(
                            raw,
                            ensure_ascii=False,
                            indent=2,
                        ),
                        encoding="utf-8",
                    )

                    rows.extend(brand_rows)

                    results.append({
                        "brand": brand,
                        "status": "SUCCESS",
                        "records": len(brand_rows),
                        "source_id": config["source_id"],
                        "outlet": config["branch"],
                        "captured_at_utc":
                            timestamp.isoformat(),
                        "coverage": (
                            "Observed rendered cards; "
                            "full coverage/variants "
                            "not certified"
                        ),
                    })

                except Exception as exc:
                    entry = {
                        "brand": brand,
                        "status": (
                            "ACCESS_RESTRICTED"
                            if isinstance(exc, AccessBlocked)
                            else "FAILED"
                        ),
                        "records": 0,
                        "error": str(exc),
                        "final_url": page.url,
                    }

                    try:
                        entry["body_preview"] = (
                            page.locator("body").inner_text(
                                timeout=5000
                            )[:1200]
                        )
                    except Exception:
                        pass

                    results.append(entry)

                finally:
                    context.close()

        finally:
            browser.close()

    # Tehzeeb is intentionally not requested again.
    results.append({
        "brand": "Tehzeeb",
        "status": "PAUSED_PREVIOUS_SECURITY_BLOCK",
        "records": 0,
        "attempted": False,
        "previous_run":
            "MENU_TEHZEEB_20261226T134646Z_235cd2",
    })

    with (
        folder / "menu_observations.csv"
    ).open(
        "w", encoding="utf-8-sig", newline=""
    ) as handle:
        writer = csv.DictWriter(
            handle, fieldnames=MENU_FIELDS
        )
        writer.writeheader()
        writer.writerows(rows)

    failures = [
        result for result in results
        if result["status"] in (
            "FAILED", "ACCESS_RESTRICTED"
        )
    ]

    manifest = {
        "run_id": run_id,
        "run_status": (
            "PARTIAL_FAILURE"
            if failures
            else "COMPLETED_WITH_PAUSED_SOURCE"
        ),
        "records": len(rows),
        "results": results,
        "output": str(folder.resolve()),
        "database_updated": False,
    }

    (folder / "batch_manifest.json").write_text(
        json.dumps(manifest, indent=2),
        encoding="utf-8",
    )

    print(json.dumps(manifest, indent=2))

    return (2 if rows else 1) if failures else 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description=(
            "Collect Daily Deli, OPTP and Dominos "
            "in one batch; Tehzeeb paused."
        )
    )

    parser.add_argument(
        "--headed", action="store_true"
    )
    parser.add_argument(
        "--output",
        type=pathlib.Path,
        default=pathlib.Path("output"),
    )

    args = parser.parse_args()

    raise SystemExit(
        collect(args.output, args.headed)
    )
