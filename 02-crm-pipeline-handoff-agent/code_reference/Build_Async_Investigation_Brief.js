// Connect after Check Closed Won Handoff.

const WINDOW =
  "PROPOSED: Monday-Friday, 15:00-18:00 PKT (10:00-13:00 UTC).";

const RESPONSE =
  "PROPOSED: acknowledge by the end of the next working window; reply with accountable person, action/blocker, evidence and next update time. Review out-of-window items at the next working window.";

const items = $input.all();
const deals = items.map(i => i.json);

if (!deals.length) {
  throw new Error(
    "No checked deals received; do not report a clean pipeline."
  );
}

const context = deals[0];

const rules = [
  "R1_MISSING_OWNER",
  "R2_OVERDUE_CLOSE_DATE",
  "R3_REQUIRED_AMOUNT",
  "R4_STALE_CUSTOMER_ACTIVITY",
  "R5_CLOSED_WON_HANDOFF"
];

const statuses = [
  "ISSUES_FOUND",
  "NO_ISSUES_IN_APPLICABLE_CHECKS",
  "NEEDS_REVIEW",
  "SKIPPED_CLOSED_LOST"
];

const seen = new Set();

for (const d of deals) {
  if (
    !d.deal_id ||
    seen.has(d.deal_id) ||
    !statuses.includes(d.check_status) ||
    !d.handoff_check ||
    !Array.isArray(d.findings) ||
    !Array.isArray(d.review_notes) ||
    d.finding_count !== d.findings.length ||
    d.findings.some(f => !rules.includes(f.rule_id))
  ) {
    throw new Error(
      "Expected unique deals from Check Closed Won Handoff."
    );
  }

  seen.add(d.deal_id);

  for (const key of [
    "evaluation_date",
    "evaluation_mode",
    "reporting_time_zone",
    "amount_policy",
    "activity_policy",
    "activity_threshold_days",
    "handoff_policy"
  ]) {
    if (d[key] == null || d[key] !== context[key]) {
      throw new Error(
        "Missing or mixed evaluation context: " + key
      );
    }
  }

  if (
    d.source_deal_count != null &&
    d.source_deal_count !== deals.length
  ) {
    throw new Error(
      "Incomplete input: include every checked deal."
    );
  }
}

const count = id =>
  deals.reduce(
    (n, d) => n + d.findings.filter(
      f => f.rule_id === id
    ).length,
    0
  );

const summary = {
  deals_received: deals.length,
  flagged_deals: deals.filter(d => d.findings.length).length,
  total_findings: deals.reduce(
    (n, d) => n + d.findings.length, 0
  ),

  missing_owner_findings: count(rules[0]),
  overdue_findings: count(rules[1]),
  amount_findings: count(rules[2]),
  stale_activity_findings: count(rules[3]),
  handoff_findings: count(rules[4]),

  no_issues_in_applicable_checks: deals.filter(
    d => d.check_status === "NO_ISSUES_IN_APPLICABLE_CHECKS"
  ).length,

  skipped_closed_lost: deals.filter(
    d => d.check_status === "SKIPPED_CLOSED_LOST"
  ).length,

  needs_review: deals.filter(
    d => d.check_status === "NEEDS_REVIEW"
  ).length,

  activity_grace_deals: deals.filter(
    d => d.activity_check === "GRACE_PERIOD_NO_CONTACT"
  ).length,

  closed_won_checked: deals.filter(
    d => d.handoff_applicable
  ).length,

  handoff_passed: deals.filter(
    d => d.handoff_check === "PASS"
  ).length
};

const evidenceFields = [
  "stage_id",
  "owner_id",
  "close_date",
  "close_date_in_reporting_zone",
  "days_overdue",
  "amount_raw",
  "amount_check",
  "amount_failure_reason",
  "last_contacted_at",
  "last_contacted_date",
  "days_since_recorded_contact",
  "created_at",
  "deal_age_without_recorded_contact",
  "activity_check",
  "handoff_owner_email",
  "handoff_kickoff_date",
  "handoff_kickoff_calendar_date",
  "handoff_summary",
  "handoff_status",
  "handoff_check",
  "handoff_gaps",
  "source_updated_at",
  "processed_at_utc"
];

const actions = deals
  .filter(
    d => d.findings.length ||
      d.check_status === "NEEDS_REVIEW"
  )
  .sort(
    (a, b) =>
      b.findings.length - a.findings.length ||
      (b.days_overdue || 0) - (a.days_overdue || 0)
  )
  .map(d => ({
    deal_id: d.deal_id,
    deal_name: d.deal_name,
    status: d.check_status,

    responsible_role: d.handoff_applicable
      ? "Sales owner + onboarding owner: coordinate handoff; Customer Success reviews acceptance"
      : d.missing_owner === true
        ? "Sales Operations: assign owner first"
        : d.owner_id
          ? "Assigned sales owner (ID " + d.owner_id + ")"
          : "Sales Operations: review",

    evidence: Object.fromEntries(
      evidenceFields.map(k => [k, d[k] ?? null])
    ),

    findings: d.findings,
    review_notes: d.review_notes
  }));

const safe = v =>
  String(v ?? "not available")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\\`*_{}\[\]<>#|]/g, "");

const lines = [
  "# CRM async investigation brief",
  "",
  `**${summary.flagged_deals} flagged deals; ${summary.total_findings} findings across ${summary.deals_received} received deals.**`,
  `Evaluation: ${context.evaluation_date} | ${context.reporting_time_zone} | ${context.evaluation_mode}.`,
  "Synthetic portfolio demo. No revenue loss, time savings or root cause has been established.",
  "",
  "## Decision needed",
  "Assign accountable owners, confirm overdue status and commercial values, agree contact follow-up and complete Closed Won onboarding handoffs.",
  "",
  "## Coverage and policies",
  `- Findings: missing owner=${summary.missing_owner_findings}; overdue=${summary.overdue_findings}; amount=${summary.amount_findings}; stale contact=${summary.stale_activity_findings}; handoff=${summary.handoff_findings}. Multiple findings may affect one deal.`,
  `- No findings in applicable checks=${summary.no_issues_in_applicable_checks}; Closed Lost skipped=${summary.skipped_closed_lost}; needs review=${summary.needs_review}. Flagged and review counts may overlap.`,
  `- Closed Won evaluated for handoff=${summary.closed_won_checked}; handoff passed=${summary.handoff_passed}. R1-R4 still exclude closed deals.`,
  `- Contact grace-period deals=${summary.activity_grace_deals}; grace is not proof of engagement and may overlap other findings.`,
  "- R1-R3: Qualified To Buy requires an owner and positive amount; due today is not overdue. These are demo business policies.",
  `- R4: Last contacted older than ${context.activity_threshold_days} calendar days is flagged. If blank, use creation age with the same grace period. This is a logged-contact proxy, not proof of a connected conversation or customer reply. Notes and edits are not contact.`,
  "- R5: Closed Won requires a syntactically valid onboarding owner email, valid date-only kickoff, summary of at least 30 characters and Accepted status. The summary check is structural, not a semantic quality assessment. No past/future kickoff SLA is evaluated.",
  "- Acceptance is an asserted CRM value, not independently verified identity, authorized sign-off or proof of onboarding delivery. No currency conversion or revenue-at-risk totals are calculated.",
  "",
  "## Action queue",
  "Working order: finding count, then days overdue; not a business risk score."
];

for (const a of actions) {
  const e = a.evidence;

  lines.push(
    "",
    `### ${safe(a.deal_name)} (ID ${safe(a.deal_id)})`,
    `- Status: ${a.status}. Responsible: ${safe(a.responsible_role)}.`,
    `- Evidence: sales owner=${safe(e.owner_id ?? "unassigned")}; reporting close=${safe(e.close_date_in_reporting_zone)}; overdue days=${safe(e.days_overdue)}; raw amount=${safe(e.amount_raw)}; last contact=${safe(e.last_contacted_at)}; contact age=${safe(e.days_since_recorded_contact)}; no-contact creation age=${safe(e.deal_age_without_recorded_contact)}.`,
    `- Handoff: owner email=${safe(e.handoff_owner_email)}; kickoff=${safe(e.handoff_kickoff_date)}; recorded status=${safe(e.handoff_status)}; check=${e.handoff_check}.`,
    `- Snapshot: normalized=${safe(e.processed_at_utc)}; source modified=${safe(e.source_updated_at)}. Source modification is not customer contact; snapshot freshness is not assessed here.`
  );

  for (const f of a.findings) {
    lines.push(
      `- ${f.rule_id}: ${safe(f.recommended_action)}`
    );

    for (const g of f.gaps || []) {
      lines.push(
        `  - ${safe(g.field)}: ${safe(g.reason)}.`
      );
    }
  }

  for (const n of a.review_notes) {
    lines.push(`- Review required: ${safe(n)}`);
  }

  lines.push(
    "- Reply with accountable person, action/blocker, evidence and next update time."
  );
}

if (!actions.length) {
  lines.push(
    "",
    "No findings or review cases in the applicable configured checks; this is not a general CRM certification."
  );
}

lines.push(
  "",
  "## Options and recommendation",
  "- A. Treat Closed Won as a completed handoff: minimal work, but delivery ownership and acceptance are unverified.",
  "- B. Require populated fields only: checks completeness, but a receiving team may still not have accepted responsibility.",
  "- C. Require fields plus recorded acceptance: chosen for the demo. Clearer handoff gate, but actor identity, summary quality and delivery require separate verification.",
  "",
  "## Proposed working agreement - confirm before operational use",
  WINDOW,
  RESPONSE,
  "Escalate unacknowledged items to the Sales Operations lead after the agreed window. The workflow sends no notification.",
  "",
  "## Acceptance criteria and verification",
  "- R1-R3: correct the accountable owner, evidence-backed close status/date or positive commercial value, then fetch fresh HubSpot data. Only the applicable finding should clear.",
  "- R4: internal notes or amount edits must not clear stale contact; verify a genuinely logged contact activity through a fresh read.",
  "- R5: Accepted alone must not clear missing fields. A complete record with Pending/Ready remains an open handoff finding. Complete fields plus recorded acceptance clear R5 after a fresh read; actor authorization is not proven by this check.",
  "- One R5 finding is emitted per affected deal, with all gaps listed. Unreturned properties, unknown option values and unmapped stages require review; malformed required handoff values are findings. Closed Lost is skipped.",
  "",
  "## Limits and evidence",
  "No automatic CRM writes, messages or issue closure. Preserve before/after snapshots and measure review time before claiming savings. Fixed-date evaluation reads current properties; it is not a historical as-of reconstruction."
);

return [{
  json: {
    evaluation_date: context.evaluation_date,
    evaluation_mode: context.evaluation_mode,
    reporting_time_zone: context.reporting_time_zone,
    amount_policy: context.amount_policy,
    activity_policy: context.activity_policy,
    handoff_policy: context.handoff_policy,
    summary,
    actions,
    brief_markdown: lines.join("\n")
  },
  pairedItem: items.map((_, index) => ({ item: index }))
}];