"""Checks the Power BI source files and the published examples. Does not open Power BI."""
import csv, json, re, unittest
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
TABLES = ROOT / "powerbi/Lahore_Food_Pricing.SemanticModel/definition/tables"
PAGES = ROOT / "powerbi/Lahore_Food_Pricing.Report/definition/pages"

def rows(name):
    with (ROOT / "examples" / name).open(newline="") as f:
        return list(csv.DictReader(f))

def fields(node):
    if isinstance(node, dict):
        for kind in ("Measure", "Column"):
            f = node.get(kind)
            if isinstance(f, dict) and "Entity" in f.get("Expression", {}).get("SourceRef", {}):
                yield f["Expression"]["SourceRef"]["Entity"], kind.lower(), f["Property"]
        for v in node.values():
            yield from fields(v)
    elif isinstance(node, list):
        for v in node:
            yield from fields(v)

class Report(unittest.TestCase):
    def test_every_visual_uses_a_real_field(self):
        model = {(p.stem, kind, n.strip("'")) for p in TABLES.glob("*.tmdl")
                 for kind, n in re.findall(r"^\t(measure|column) ('[^']+'|\S+)", p.read_text(encoding="utf-8-sig"), re.M)}
        visuals = list(PAGES.glob("*/visuals/*/visual.json"))
        self.assertTrue(visuals)
        for path in visuals:
            for f in fields(json.loads(path.read_text(encoding="utf-8-sig"))):
                self.assertIn(f, model, path)

    def test_six_pages_in_order(self):
        order = json.loads((PAGES / "pages.json").read_text(encoding="utf-8-sig"))["pageOrder"]
        self.assertEqual(len(order), 6)
        self.assertEqual(set(order), {p.name for p in PAGES.iterdir() if p.is_dir()})

    def test_no_passwords_or_personal_paths(self):
        for p in ROOT.rglob("*"):
            if p.suffix in {".json", ".tmdl", ".pbir", ".pbip", ".csv", ".sql", ".md"}:
                self.assertNotRegex(p.read_text(encoding="utf-8-sig"), r"""(?i)C:[\\/]+Users|password["']?\s*[=:]\s*["'][^"']+["']""", p.name)

class Examples(unittest.TestCase):
    def test_basket_totals_add_up(self):
        items = rows("basket_items.csv")
        for t in rows("basket_totals.csv"):
            mine = [i for i in items if i["brand"] == t["brand"]]
            self.assertEqual(len(mine), 3)
            self.assertEqual(sum(float(i["price_pkr"]) for i in mine), float(t["basket_pkr"]))
            self.assertEqual(any(i["price_label"] == "Starting" for i in mine), t["is_minimum"] == "t")

    def test_combo_savings_add_up(self):
        for d in rows("combo_savings.csv"):
            whole, combo = float(d["separate_price"]), float(d["deal_price"])
            self.assertEqual(whole - combo, float(d["saving_pkr"]))
            self.assertAlmostEqual((whole - combo) / whole, float(d["saving_pct"]), places=4)

    def test_headline_counts(self):
        b = rows("brand_summary.csv")
        self.assertEqual((sum(int(x["prices"]) for x in b), sum(int(x["starting_prices"]) for x in b)), (410, 82))

if __name__ == "__main__":
    unittest.main()
