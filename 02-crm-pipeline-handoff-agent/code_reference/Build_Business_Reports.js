// Normal Code node: JavaScript / Run Once for All Items.
// Main input: Validate AI Investigation.
// Reads only already-executed ancestors.

const ai = $input.first().json;
const snap = $("Capture CRM Snapshot").first().json;

const resolution = JSON.parse(
  $("Compare CRM Snapshots").first().json.report_json
);

const runId = String($execution.id);
const age = Date.now() - Date.parse(snap.read?.observed_at);

const stop = message => {
  throw new Error("Business reports: " + message);
};

if (
  ai.schema !== "CRM_AI_INVESTIGATION_V3" ||
  ai.run_id !== runId ||
  snap.read?.run_id !== runId ||
  resolution.run_id !== runId ||
  ai.tool_evidence_matched !== true ||
  snap.read.complete_page !== true ||
  !Number.isFinite(age) ||
  age < -15000 ||
  age > 300000 ||
  JSON.stringify(resolution.read) !==
    JSON.stringify(snap.read) ||
  JSON.stringify(resolution.context) !==
    JSON.stringify(snap.context) ||
  JSON.stringify(ai.evidence_bundle?.evidence?.E1?.read) !==
    JSON.stringify(snap.read)
) {
  stop(
    "Expected matching current-execution evidence. Run the whole workflow unpinned."
  );
}

const deals = snap.deals;

if (
  !Array.isArray(deals) ||
  !deals.length ||
  new Set(deals.map(d => d.deal_id)).size !== deals.length
) {
  stop("Missing or duplicate deals.");
}

const selected = deals.find(d => d.deal_id === ai.deal_id);

if (
  !selected ||
  deals.some(
    d =>
      !Array.isArray(d.findings) ||
      !Array.isArray(d.review_notes)
  )
) {
  stop("Incomplete checked deals.");
}

const keys = deals.flatMap(
  d => d.findings.map(f => d.deal_id + "|" + f.rule_id)
).sort();

if (
  new Set(keys).size !== keys.length ||
  JSON.stringify(keys) !==
    JSON.stringify(snap.findings.map(f => f.key).sort()) ||
  keys.length !== resolution.summary.current_open_findings ||
  JSON.stringify(
    selected.findings.map(f => f.rule_id).sort()
  ) !== JSON.stringify([...ai.current_rule_ids].sort())
) {
  stop("Finding counts or selected deal do not agree.");
}

const labels = {
  R1_MISSING_OWNER: "Missing sales owner",
  R2_OVERDUE_CLOSE_DATE: "Overdue close date",
  R3_REQUIRED_AMOUNT: "Required amount",
  R4_STALE_CUSTOMER_ACTIVITY: "Recorded contact overdue",
  R5_CLOSED_WON_HANDOFF: "Onboarding handoff"
};

const actions = {
  R1_MISSING_OWNER:
    "Sales Operations to confirm the accountable owner and arrange assignment.",
  R2_OVERDUE_CLOSE_DATE:
    "Confirm current deal status and the evidence-backed expected close date.",
  R3_REQUIRED_AMOUNT:
    "Validate the commercial amount against supporting evidence; correct if appropriate.",
  R4_STALE_CUSTOMER_ACTIVITY:
    "Review logged contact history and agree follow-up; record genuine activity only.",
  R5_CLOSED_WON_HANDOFF:
    "Confirm receiving owner, kickoff, handoff summary and recorded acceptance."
};

const statuses = {
  BASELINE_OPEN: "Open",
  STILL_OPEN: "Open",
  NEW_FINDING: "New",
  REOPENED: "Reopened"
};

const events = new Map(
  resolution.events.map(e => [e.key, e])
);

const gapLabels = {
  onboarding_owner_email: "owner email",
  onboarding_kickoff_date: "kickoff date",
  onboarding_handoff_summary: "handoff summary",
  onboarding_handoff_status: "acceptance"
};

function evidence(d, rule) {
  if (rule === "R1_MISSING_OWNER") {
    return "Sales-owner field is blank.";
  }

  if (rule === "R2_OVERDUE_CLOSE_DATE") {
    return `Close ${d.close_date_in_reporting_zone}; ${d.days_overdue} days overdue at evaluation.`;
  }

  if (rule === "R3_REQUIRED_AMOUNT") {
    return `Amount check failed: ${
      d.amount_failure_reason ||
      "missing, invalid or non-positive amount"
    }.`;
  }

  if (rule === "R4_STALE_CUSTOMER_ACTIVITY") {
    return d.last_contacted_date
      ? `Last contact ${d.last_contacted_date}; ${d.days_since_recorded_contact} calendar days ago at evaluation.`
      : `No recorded contact; creation age ${d.deal_age_without_recorded_contact} days at evaluation.`;
  }

  return "Handoff gaps: " +
    (d.handoff_gaps || [])
      .map(g => gapLabels[g.field] || g.field)
      .join(", ");
}

const queue = [];

const ordered = [...deals].sort(
  (a, b) =>
    b.findings.length - a.findings.length ||
    (b.days_overdue || 0) - (a.days_overdue || 0) ||
    String(a.deal_name).localeCompare(String(b.deal_name))
);

for (const d of ordered) {
  for (const f of d.findings) {
    if (!labels[f.rule_id]) {
      stop("Unknown rule: " + f.rule_id);
    }

    const event = events.get(
      d.deal_id + "|" + f.rule_id
    );

    if (!event || !statuses[event.status]) {
      stop("Missing open-finding resolution event.");
    }

    const role =
      f.rule_id === "R1_MISSING_OWNER"
        ? "Sales Operations"
        : f.rule_id === "R5_CLOSED_WON_HANDOFF"
          ? "Sales + Customer Success"
          : String(d.owner_id ?? "").trim()
            ? "Assigned sales owner"
            : "Sales Operations → sales owner";

    queue.push({
      kind: "FINDING",
      deal: d.deal_name,
      deal_id: d.deal_id,
      rule_id: f.rule_id,
      issue: labels[f.rule_id],
      evidence: evidence(d, f.rule_id),
      role,
      next_action: actions[f.rule_id],
      status: statuses[event.status]
    });
  }

  if (
    d.review_notes.length ||
    d.check_status === "NEEDS_REVIEW"
  ) {
    queue.push({
      kind: "DATA_REVIEW",
      deal: d.deal_name,
      deal_id: d.deal_id,
      rule_id: "",
      issue: "Data needs review",
      evidence:
        d.review_notes.join("; ") ||
        "Rule coverage needs review.",
      role: "Sales Operations",
      next_action:
        "Confirm source data and rule scope before deciding an action.",
      status: "Review"
    });
  }
}

const unresolved = resolution.events.filter(
  e =>
    [
      "MISSING_FROM_READ",
      "SCOPE_CHANGED_REVIEW",
      "UNVERIFIED_REVIEW"
    ].includes(e.status)
);

for (const e of unresolved) {
  queue.push({
    kind: "RESOLUTION_REVIEW",
    deal: e.deal_name,
    deal_id: e.deal_id,
    rule_id: e.rule_id,
    issue: "Resolution needs verification",
    evidence: e.note,
    role: "Sales Operations",
    next_action:
      "Verify access, scope and rule-specific pass evidence before closing the finding.",
    status: "Review"
  });
}

const metrics = {
  deals_received: deals.length,

  flagged_deals:
    deals.filter(d => d.findings.length).length,

  total_findings: keys.length,

  needs_review:
    deals.filter(
      d =>
        d.check_status === "NEEDS_REVIEW" ||
        d.review_notes.length
    ).length,

  handoff_passed:
    deals.filter(d => d.handoff_check === "PASS").length,

  skipped_closed_lost:
    deals.filter(
      d => d.check_status === "SKIPPED_CLOSED_LOST"
    ).length,

  newly_cleared:
    resolution.summary.verified_cleared_this_run,

  reopened:
    resolution.summary.reopened_this_run,

  remains_clear:
    resolution.events.filter(
      e => e.status === "REMAINS_CLEAR"
    ).length,

  resolution_review: unresolved.length
};

const cleanSelected =
  selected.findings.length === 0 &&
  selected.review_notes.length === 0 &&
  selected.check_status !== "NEEDS_REVIEW";

const aiDisplay = cleanSelected
  ? "WITHHELD_NO_CURRENT_FINDINGS"
  : selected.review_notes.length ||
      selected.check_status === "NEEDS_REVIEW"
    ? "WITHHELD_DATA_REVIEW"
    : ai.content_review_flags.length
      ? "WITHHELD_CONTENT_FLAGS"
      : "UNAPPROVED_DRAFT";

const focus = cleanSelected
  ? "No corrective action is required under the configured checks. " +
    (
      selected.handoff_check === "PASS"
        ? "The recorded handoff passes; this does not establish completed onboarding delivery."
        : "Continue routine monitoring."
    )
  : `${selected.findings.length} current finding(s). Use the rule-based queue above for accountable human follow-up.`;

const esc = value =>
  String(value ?? "").replace(
    /[&<>"']/g,
    c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c])
  );

const readAt = new Intl.DateTimeFormat(
  "en-GB",
  {
    timeZone: snap.context.reporting_time_zone,
    dateStyle: "medium",
    timeStyle: "short"
  }
).format(new Date(snap.read.observed_at));

const shown = queue.slice(0, 8);

const rows = shown.map(q => `
<tr>
  <td>
    <strong>${esc(q.deal)}</strong>
    <small>${esc(q.status)}</small>
  </td>
  <td>
    <strong>${esc(q.issue)}</strong>
    <small>${esc(q.evidence)}</small>
  </td>
  <td>${esc(q.role)}</td>
  <td>${esc(q.next_action)}</td>
</tr>
`).join("");

const aiSection =
  aiDisplay === "UNAPPROVED_DRAFT"
    ? `
<div class="ai">
  <b>AI draft · review before use</b>
  <p>${esc(ai.ai_answer.next_action)}</p>
  <ul>
    ${ai.ai_answer.unknowns
      .slice(0, 2)
      .map(q => `<li>${esc(q)}</li>`)
      .join("")}
  </ul>
</div>`
    : "";

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy"
 content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>CRM brief · Run ${esc(runId)}</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#edf2f6;color:#203448;font:14px/1.45 Arial,sans-serif}
main{max-width:1050px;margin:28px auto;background:white;padding:32px;border-top:6px solid #087f8c}
header{display:flex;justify-content:space-between;gap:20px;border-bottom:1px solid #dbe3e9;padding-bottom:16px}
h1{font-size:27px;margin:2px 0 5px;letter-spacing:-.6px}
h2{font-size:17px;margin:23px 0 10px}
p{margin:7px 0}
.eyebrow{color:#087f8c;font-size:11px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase}
.meta{font-size:12px;color:#566b7c}
.badge{display:inline-block;background:#fff2d9;color:#755118;padding:5px 9px;border-radius:5px;font-size:11px;font-weight:bold;white-space:nowrap}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:19px 0}
.stat{background:#f1f6f8;padding:13px 16px;border-radius:6px}
.stat b{display:block;font-size:28px;color:#113c54}
.stat span{font-size:12px;color:#566b7c}
.decision{padding:12px 15px;border-left:3px solid #087f8c;background:#f4faf9}
table{width:100%;border-collapse:collapse;table-layout:fixed}
th{text-align:left;background:#163e53;color:white;padding:9px;font-size:12px}
td{padding:11px 9px;vertical-align:top;border-bottom:1px solid #dbe3e9;font-size:12px;overflow-wrap:anywhere}
td small{display:block;color:#607181;margin-top:4px}
th:nth-child(1){width:20%}
th:nth-child(2){width:29%}
th:nth-child(3){width:18%}
th:nth-child(4){width:33%}
.note{font-size:11px;color:#607181}
.focus{border:1px solid #dbe3e9;border-radius:6px;padding:13px 16px}
.ai{margin-top:10px;padding-top:9px;border-top:1px solid #dbe3e9;font-size:12px}
ul{padding-left:18px;margin:6px 0}
.resolution{padding:10px 0;font-size:13px}
footer{margin-top:22px;padding-top:12px;border-top:1px solid #dbe3e9;font-size:10px;color:#607181}
@media(max-width:650px){
  main{margin:0;padding:18px}
  .stats{grid-template-columns:repeat(2,1fr)}
  header{display:block}
  table{table-layout:auto}
  td,th{font-size:11px;padding:7px}
}
@media print{
  @page{size:A4;margin:12mm}
  body{background:white;font-size:11px}
  main{margin:0;padding:0;max-width:none;border-top-width:4px}
  h1{font-size:23px}
  h2{margin-top:16px}
  .stats{margin:13px 0;gap:8px}
  .stat{padding:8px 12px}
  .stat b{font-size:23px}
  td{padding:8px;font-size:10px}
  th{font-size:10px}
  tr,.focus,.stats{break-inside:avoid}
  thead{display:table-header-group}
}
</style>
</head>
<body>
<main>
<header>
  <div>
    <div class="eyebrow">Sales Operations · Synthetic demo</div>
    <h1>CRM review brief</h1>
    <div class="meta">
      Data read: ${esc(readAt)} · ${esc(snap.context.reporting_time_zone)}<br>
      Evaluation: ${esc(snap.context.evaluation_date)} ·
      ${esc(snap.context.evaluation_mode)} · Run ${esc(runId)}
    </div>
  </div>
  <div><span class="badge">Human review required</span></div>
</header>

<div class="stats">
${[
  [metrics.deals_received, "Deals received"],
  [metrics.flagged_deals, "Deals flagged"],
  [metrics.total_findings, "Open findings"],
  [
    metrics.needs_review + metrics.resolution_review,
    "Review cases*"
  ]
].map(([v, k]) => `
  <div class="stat">
    <b>${v}</b><span>${k}</span>
  </div>
`).join("")}
</div>

<div class="decision">
  <b>Decision needed</b>
  <p>
    ${
      metrics.total_findings
        ? `Confirm accountable people and evidence-backed corrections for ${metrics.total_findings} open finding(s).`
        : "No current findings under the configured checks."
    }
    ${
      metrics.needs_review + metrics.resolution_review
        ? "Review the uncertain cases before treating them as resolved."
        : "Continue monitoring after human follow-up."
    }
  </p>
</div>

<h2>Action queue</h2>
${
  queue.length
    ? `
<table>
  <thead>
    <tr>
      <th>Deal / status</th>
      <th>Issue / evidence</th>
      <th>Responsible team</th>
      <th>Next human action</th>
    </tr>
  </thead>
  <tbody>${rows}</tbody>
</table>`
    : "<p>No findings or review cases require an action in this snapshot.</p>"
}

<p class="note">
  ${
    queue.length > shown.length
      ? `Showing ${shown.length} of ${queue.length} entries; the Excel file contains the full queue. `
      : ""
  }
  Ordered by finding count, then days overdue;
  this is not a business-risk score.
</p>

<h2>Resolution update</h2>
<div class="resolution">
  <b>${metrics.newly_cleared}</b> newly cleared ·
  <b>${metrics.reopened}</b> reopened ·
  <b>${metrics.remains_clear}</b> remain clear ·
  <b>${metrics.resolution_review}</b> require verification
</div>

<h2>Selected deal check</h2>
<div class="focus">
  <b>${esc(selected.deal_name)}</b>
  <p>${esc(focus)}</p>
  ${aiSection}
</div>

<footer>
  Demo policies: owner, close date, amount, recorded contact and
  Closed Won handoff.
  ${metrics.handoff_passed} handoffs pass;
  ${metrics.skipped_closed_lost} Closed Lost deals skipped.
  *Review cases combine data-review deals and unresolved history
  cases and may overlap.
  Current values are evaluated against the stated date;
  this is not a historical reconstruction.
  CRM acceptance is not proof of authorized sign-off or delivery.
  No CRM updates or notifications are sent.
  Detailed evidence remains in workflow outputs and saved tracking state.
</footer>
</main>
</body>
</html>`;

return [{
  json: {
    schema: "CRM_BUSINESS_REPORTS_V1",
    run_id: runId,
    evaluation_date: snap.context.evaluation_date,
    summary: metrics,

    selected_deal: {
      deal_id: selected.deal_id,
      name: selected.deal_name,
      current_rule_ids: ai.current_rule_ids,
      ai_display_status: aiDisplay
    },

    action_rows: queue,
    brief_html: html,

    html_base64:
      Buffer.from(html, "utf8").toString("base64"),

    html_file_name:
      `CRM_Brief_Run_${runId}.html`,

    excel_file_name:
      `CRM_Action_List_Run_${runId}.xlsx`
  }
}];