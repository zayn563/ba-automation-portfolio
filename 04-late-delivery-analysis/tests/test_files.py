"""Checks the Power BI and n8n files as text. Does not open Power BI or send messages."""
import json, re, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TABLES = ROOT / "powerbi/Late_Delivery_Analysis.SemanticModel/definition/tables"
PAGES = ROOT / "powerbi/Late_Delivery_Analysis.Report/definition/pages"
FLOW = json.loads((ROOT / "n8n/late_delivery_reminders.json").read_text(encoding="utf-8"))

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

    def test_four_pages(self):
        order = json.loads((PAGES / "pages.json").read_text(encoding="utf-8-sig"))["pageOrder"]
        self.assertEqual(len(order), 4)
        self.assertEqual(set(order), {p.name for p in PAGES.iterdir() if p.is_dir()})

class Workflow(unittest.TestCase):
    def test_steps_are_connected_to_real_steps(self):
        names = {n["name"] for n in FLOW["nodes"]}
        for start, out in FLOW["connections"].items():
            self.assertIn(start, names)
            for branch in out["main"]:
                for link in branch:
                    self.assertIn(link["node"], names)

    def test_published_workflow_is_off_and_has_no_private_values(self):
        self.assertFalse(FLOW["active"])
        self.assertTrue(all("credentials" not in n for n in FLOW["nodes"]))
        settings = next(n for n in FLOW["nodes"] if n["name"] == "Settings")["parameters"]["assignments"]["assignments"]
        self.assertEqual({a["name"]: a["value"] for a in settings}["my_whatsapp"], "92XXXXXXXXXX")

class Private(unittest.TestCase):
    def test_no_phone_numbers_passwords_or_personal_paths(self):
        for p in ROOT.rglob("*"):
            if p.suffix in {".json", ".tmdl", ".pbir", ".pbip", ".sql", ".md"}:
                text = p.read_text(encoding="utf-8-sig")
                self.assertNotRegex(text, r"(?<!\d)(92|0)3\d{9}(?!\d)", p.name)
                self.assertNotRegex(text, r"""(?i)C:[\\/]+Users|password["']?\s*[=:]\s*["'][^"']+["']""", p.name)

if __name__ == "__main__":
    unittest.main()
