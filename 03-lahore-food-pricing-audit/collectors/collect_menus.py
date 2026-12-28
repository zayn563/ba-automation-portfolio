"""Collect observed public menu prices without assuming checkout context."""
import argparse
import csv
import datetime as dt
import json
import math
import pathlib
import re
import uuid

SITES = {
    "KFC": ("S01", "https://www.kfcpakistan.com/menu"),
    "Cheezious": ("S02", "https://cheezious.com/menu"),
}

FIELDS = [
    "observation_id", "run_id", "brand", "channel", "item_name_raw",
    "item_name_normalized", "displayed_price_pkr", "price_label",
    "variant_detail", "outlet", "location_scope", "payment_mode",
    "tax_basis", "captured_date", "captured_at_utc", "source_id",
    "source_url", "match_confidence", "session_id",
]

EXTRACT_JS = r"""() => Array.from(document.querySelectorAll('h3')).map(h => {
  let p = h.parentElement;
  for (let i = 0; i < 5 && p; i++, p = p.parentElement) {
    const text = p.innerText || '';
    if (/\bRs\.?\s*[\d,]+/i.test(text) &&
        p.querySelectorAll('h3').length === 1) {
      const match = text.match(/\bRs\.?\s*[\d,]+(?:\.\d{1,2})?/i);
      const name = h.innerText.trim();
      if (!name) return null;
      return {
        name,
        price_text: match[0],
        starting_price: /starting price/i.test(text)
      };
    }
  }
  return null;
}).filter(Boolean)"""

RESTRICTED = re.compile(
    r"confirm you are a human|access.{0,20}denied|verify.{0,20}human",
    re.I,
)


def normalize_cards(brand, cards, run_id, captured_date,
                    captured_at_utc=None):
    source_id, source_url = SITES[brand]
    rows = []

    for index, card in enumerate(cards, 1):
        if isinstance(card, list):
            name, amount, starting = card
        else:
            name = card["name"]
            starting = bool(card.get("starting_price"))
            text = re.sub(
                r"^\s*Rs\.?\s*", "",
                card.get("price_text") or "", flags=re.I,
            )
            amount = float(text.replace(",", ""))

        if (
            not name.strip()
            or not isinstance(amount, (int, float))
            or not math.isfinite(amount)
            or amount <= 0
        ):
            raise ValueError("Missing name or invalid price; review source.")

        rows.append(dict(zip(FIELDS, [
            f"{brand.upper()}_{index:04d}",
            run_id,
            brand,
            "Direct website",
            name,
            re.sub(r"\s+", " ", name.strip().lower()),
            amount,
            "Starting" if starting else "Listed",
            None,
            None,
            "Location not selected",
            None,
            "Unknown",
            captured_date,
            captured_at_utc,
            source_id,
            source_url,
            "Partial",
            run_id,
        ])))

    return rows


def write_rows(path, rows):
    with path.open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(rows)


def check_access(page):
    body = page.locator("body").inner_text(timeout=10000)
    if RESTRICTED.search(body):
        raise RuntimeError(
            "Possible access restriction; stopped without bypass."
        )


def wait_for_cards(page, timeout=45000):
    page.wait_for_function(
        f"() => ({EXTRACT_JS})().length > 0",
        timeout=timeout,
    )
    check_access(page)


def open_menu(page, brand, assist=False):
    from playwright.sync_api import TimeoutError as PlaywrightTimeout

    def visit(url):
        print(f"[{brand}] Opening {url}", flush=True)

        response = page.goto(
            url,
            wait_until="domcontentloaded",
            timeout=60000,
        )

        if response is not None and response.status >= 400:
            raise RuntimeError(f"HTTP {response.status}; stopped.")

        check_access(page)

    def enter_guest():
        guest = page.get_by_role(
            "button",
            name="CONTINUE AS A GUEST",
            exact=True,
        )

        guest.wait_for(state="visible", timeout=30000)

        print(
            "[Cheezious] Selecting CONTINUE AS A GUEST...",
            flush=True,
        )

        guest.click(timeout=15000)
        guest.wait_for(state="hidden", timeout=30000)

        page.wait_for_url(
            "https://cheezious.com/",
            wait_until="domcontentloaded",
            timeout=30000,
        )

        check_access(page)

    try:
        if brand == "KFC":
            visit(SITES[brand][1])
            wait_for_cards(page)
            return

        visit("https://cheezious.com/auth/login")
        enter_guest()

        print(
            "[Cheezious] Waiting for homepage categories...",
            flush=True,
        )

        page.locator(
            'img[alt="catagory_img"]'
        ).first.wait_for(
            state="visible",
            timeout=45000,
        )

        check_access(page)

        # Guest entry returns home. Now open the public menu
        # using the same browser session.
        visit(SITES[brand][1])
        wait_for_cards(page, timeout=60000)

    except PlaywrightTimeout as exc:
        check_access(page)

        if brand != "Cheezious" or not assist:
            raise RuntimeError(
                "Guest/menu transition timed out. "
                "See final_url and body_preview in the log."
            ) from exc

        print(
            "\nGuest/menu navigation needs inspection.",
            flush=True,
        )
        print(
            "If the guest choice is visible, "
            "click CONTINUE AS A GUEST.",
            flush=True,
        )
        print(
            "Wait for the homepage or menu. "
            "Do not use phone login or select a location.",
            flush=True,
        )

        input(
            "Return to PowerShell and press Enter "
            "when that page has settled: "
        )

        check_access(page)

        guest = page.get_by_role(
            "button",
            name="CONTINUE AS A GUEST",
            exact=True,
        )

        if guest.is_visible():
            enter_guest()

        visit(SITES[brand][1])
        wait_for_cards(page, timeout=60000)



def collect(output, headed=False, brand="all", assist=False):
    from playwright.sync_api import sync_playwright

    selected = list(SITES) if brand == "all" else [brand]

    now = dt.datetime.now(dt.timezone.utc)
    run_id = (
        now.strftime("MENU_%Y%m%dT%H%M%SZ_")
        + uuid.uuid4().hex[:6]
    )

    output = pathlib.Path(output) / run_id
    output.mkdir(parents=True, exist_ok=False)

    records = []
    log = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=not headed)

        try:
            for current_brand in selected:
                context = browser.new_context(
                    locale="en-PK",
                    timezone_id="Asia/Karachi",
                    viewport={"width": 1366, "height": 900},
                )

                page = context.new_page()

                try:
                    open_menu(
                        page,
                        current_brand,
                        assist=assist,
                    )

                    cards = page.evaluate(EXTRACT_JS)

                    if not cards:
                        raise RuntimeError(
                            "No price cards; do not infer an empty menu."
                        )

                    timestamp = dt.datetime.now(dt.timezone.utc)
                    local_date = timestamp.astimezone(
                        dt.timezone(dt.timedelta(hours=5))
                    ).date().isoformat()

                    rows = normalize_cards(
                        current_brand,
                        cards,
                        run_id,
                        local_date,
                        timestamp.isoformat(),
                    )

                    raw_path = (
                        output
                        / f"{current_brand.lower()}_raw_cards.json"
                    )

                    raw_path.write_text(
                        json.dumps(
                            cards,
                            ensure_ascii=False,
                            indent=2,
                        ),
                        encoding="utf-8",
                    )

                    records.extend(rows)

                    log.append({
                        "brand": current_brand,
                        "source_url": SITES[current_brand][1],
                        "final_url": page.url,
                        "status": "Observed public menu",
                        "records": len(rows),
                        "captured_at_utc": timestamp.isoformat(),
                        "scope": (
                            "No outlet, location or payment selected"
                        ),
                        "coverage": (
                            "Observed rendered cards; "
                            "full menu coverage not certified"
                        ),
                    })

                except Exception as exc:
                    entry = {
                        "brand": current_brand,
                        "source_url": SITES[current_brand][1],
                        "final_url": page.url,
                        "status": "Collection failed",
                        "records": 0,
                        "error": str(exc),
                    }

                    try:
                        entry["body_preview"] = page.locator(
                            "body"
                        ).inner_text(timeout=5000)[:2000]
                    except Exception:
                        pass

                    log.append(entry)

                finally:
                    context.close()

        finally:
            browser.close()

    write_rows(output / "menu_observations.csv", records)

    (output / "collection_log.json").write_text(
        json.dumps(log, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    failed = [
        entry["brand"]
        for entry in log
        if entry["status"] == "Collection failed"
    ]

    run_status = (
        "PARTIAL" if failed and records
        else "FAILED" if failed
        else "SUCCESS"
    )

    print(json.dumps({
        "run_id": run_id,
        "output": str(output.resolve()),
        "records": len(records),
        "run_status": run_status,
        "requested_brands": selected,
        "failed_brands": failed,
        "log": log,
    }, ensure_ascii=False, indent=2))

    return 2 if failed and records else 1 if failed else 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)

    parser.add_argument(
        "--output",
        type=pathlib.Path,
        default=pathlib.Path("output"),
    )
    parser.add_argument("--headed", action="store_true")
    parser.add_argument(
        "--brand",
        choices=["all", "KFC", "Cheezious"],
        default="all",
    )
    parser.add_argument(
        "--assist",
        action="store_true",
        help="Offer a manual menu-click fallback",
    )

    args = parser.parse_args()

    if args.assist and not args.headed:
        parser.error("--assist requires --headed")

    raise SystemExit(collect(
        args.output,
        args.headed,
        args.brand,
        args.assist,
    ))


if __name__ == "__main__":
    main()
