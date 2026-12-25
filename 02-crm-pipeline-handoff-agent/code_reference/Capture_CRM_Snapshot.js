const items = $input.all();
const deals = items.map(item => item.json);

if (!deals.length) {
  throw new Error("No checked deals received.");
}

const first = deals[0];
const meta = first.read_meta;

if (
  !meta ||
  meta.run_id !== String($execution.id) ||
  meta.complete_page !== true ||
  !Number.isFinite(Date.parse(meta.observed_at)) ||
  Date.now() - Date.parse(meta.observed_at) > 300000
) {
  throw new Error(
    "Expected current-execution source evidence. Unpin data and execute the whole workflow."
  );
}

const contextKeys = [
  "evaluation_date",
  "evaluation_mode",
  "reporting_time_zone",
  "amount_policy",
  "activity_policy",
  "activity_threshold_days",
  "handoff_policy"
];

const context = Object.fromEntries(
  contextKeys.map(key => [key, first[key]])
);

context.pipeline_id = meta.pipeline_id;
context.validation_contract =
  "CRM_WEEK1_FIVE_RULES_V1";

const allowedRules = new Set([
  "R1_MISSING_OWNER",
  "R2_OVERDUE_CLOSE_DATE",
  "R3_REQUIRED_AMOUNT",
  "R4_STALE_CUSTOMER_ACTIVITY",
  "R5_CLOSED_WON_HANDOFF"
]);

const seen = new Set();
const findings = [];

for (const d of deals) {
  if (
    !d.deal_id ||
    seen.has(d.deal_id) ||
    !Array.isArray(d.findings) ||
    d.finding_count !== d.findings.length ||
    d.source_deal_count !== deals.length ||
    JSON.stringify(d.read_meta) !==
      JSON.stringify(meta) ||
    contextKeys.some(
      key => d[key] == null || d[key] !== first[key]
    )
  ) {
    throw new Error(
      "Incomplete, duplicate or mixed snapshot."
    );
  }

  seen.add(d.deal_id);

  for (const finding of d.findings) {
    if (!allowedRules.has(finding.rule_id)) {
      throw new Error(
        "Unsupported rule in snapshot."
      );
    }

    findings.push({
      key: d.deal_id + "|" + finding.rule_id,
      deal_id: d.deal_id,
      deal_name: d.deal_name,
      rule_id: finding.rule_id
    });
  }
}

if (
  new Set(findings.map(f => f.key)).size !==
  findings.length
) {
  throw new Error("Duplicate finding keys.");
}

return [{
  json: {
    schema: "CRM_SNAPSHOT_V1",
    read: meta,
    context,
    deals,
    findings
  },

  pairedItem: items.map(
    (_, index) => ({ item: index })
  )
}];