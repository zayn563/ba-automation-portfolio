// Normal Code node: JavaScript / Run Once for All Items.
// Main input: Build Business Reports.

const report = $input.first().json;

if (
  report.schema !== "CRM_BUSINESS_REPORTS_V1" ||
  report.run_id !== String($execution.id) ||
  !Array.isArray(report.action_rows)
) {
  throw new Error(
    "Expected business reports from this execution."
  );
}

// Preserve source values as text, including formula-like strings.
const cell = value => {
  const text = String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .trim();

  return /^[=+@-]/.test(text)
    ? "'" + text
    : text;
};

const rows = report.action_rows.length
  ? report.action_rows
  : [{
      kind: "NOTICE",
      deal: "",
      deal_id: "",
      rule_id: "",
      issue: "No open findings or review cases",
      evidence: "Configured checks only.",
      role: "",
      next_action: "Continue routine monitoring.",
      status: "No action items"
    }];

return rows.map(row => ({
  json: {
    "Deal": cell(row.deal),
    "Issue": cell(row.issue),
    "Evidence": cell(row.evidence),
    "Responsible team": cell(row.role),
    "Next human action": cell(row.next_action),
    "Status": cell(row.status),
    "Record type": cell(row.kind),
    "Deal ID": cell(row.deal_id),
    "Rule ID": cell(row.rule_id),
    "Evaluation date": report.evaluation_date,
    "Run ID": report.run_id
  },

  pairedItem: {item: 0}
}));