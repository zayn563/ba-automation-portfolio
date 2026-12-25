const current =
  $("Capture CRM Snapshot").first().json;

const TRACKER = "CRM_WEEK1_V1";

if (
  current.schema !== "CRM_SNAPSHOT_V1" ||
  current.read.run_id !== String($execution.id) ||
  !Number.isFinite(
    Date.parse(current.read.observed_at)
  ) ||
  Date.now() -
    Date.parse(current.read.observed_at) >
    300000
) {
  throw new Error(
    "Current-run snapshot required."
  );
}

// Load the one saved tracker row.
let state = null;

for (const item of $input.all()) {
  const row = item.json;

  // First run: Always Output Data supplies {}.
  if (!row.tracker_id && !row.payload_json) {
    continue;
  }

  if (
    row.tracker_id !== TRACKER ||
    state ||
    typeof row.payload_json !== "string"
  ) {
    throw new Error(
      "Expected at most one row for this tracker. Check the table and Get filter."
    );
  }

  state = JSON.parse(row.payload_json);
}

if (
  state &&
  (
    !state.baseline ||
    !state.latest?.snapshot ||
    !state.latest.ledger
  )
) {
  throw new Error(
    "Saved tracking state is incomplete."
  );
}

const firstRun = !state;
const baseline = state?.baseline || current;
const previous = state?.latest.snapshot;

// Do not compare different policies or evaluation dates.
for (
  const saved of [baseline, previous].filter(Boolean)
) {
  if (
    saved.schema !== current.schema ||
    JSON.stringify(saved.context) !==
      JSON.stringify(current.context)
  ) {
    throw new Error(
      "Policy, evaluation date or scope changed. Use a separately named tracking table for a new baseline."
    );
  }
}

// Reject reused or out-of-order source evidence.
if (
  previous &&
  (
    previous.read.run_id === current.read.run_id ||
    Date.parse(current.read.observed_at) <=
      Date.parse(previous.read.observed_at) ||
    Date.parse(current.read.started_at) <
      Date.parse(previous.read.observed_at) ||
    (
      current.read.request_id &&
      current.read.request_id ===
        previous.read.request_id
    )
  )
) {
  throw new Error(
    "Read is reused, old or overlapping. Run the complete workflow once at a time with data unpinned."
  );
}

const rows = new Map(
  current.deals.map(d => [d.deal_id, d])
);

const active = new Map(
  current.findings.map(f => [f.key, f])
);

const oldLedger = state?.latest.ledger || {};

const seeds = new Map(
  [
    ...baseline.findings,
    ...Object.values(oldLedger),
    ...current.findings
  ].map(f => [f.key, f])
);

const clear = status =>
  [
    "VERIFIED_CLEARED",
    "REMAINS_CLEAR"
  ].includes(status);

const validDay = value =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(
    Date.parse(value + "T00:00:00Z")
  ) &&
  new Date(value + "T00:00:00Z")
    .toISOString()
    .slice(0, 10) === value;

// A disappeared finding is not automatically resolved.
// Require rule-specific pass evidence.
function verify(d, rule) {
  if (!d) {
    return {
      status: "MISSING_FROM_READ",
      note:
        "Deal absent: deletion, access or filter changes are not a verified resolution."
    };
  }

  let pass = false;
  let notApplicable = false;

  if (rule === "R1_MISSING_OWNER") {
    pass =
      d.owner_check === "PASS" &&
      String(d.owner_id ?? "").trim() !== "";

    notApplicable =
      d.owner_check === "NOT_APPLICABLE";

  } else if (
    rule === "R2_OVERDUE_CLOSE_DATE"
  ) {
    pass =
      d.overdue_check === "PASS" &&
      validDay(d.close_date_in_reporting_zone) &&
      d.close_date_in_reporting_zone >=
        d.evaluation_date;

    notApplicable =
      d.overdue_check === "NOT_APPLICABLE";

  } else if (
    rule === "R3_REQUIRED_AMOUNT"
  ) {
    pass =
      d.amount_check === "PASS" &&
      d.amount_parse_status === "parsed" &&
      Number.isFinite(d.amount) &&
      d.amount > 0;

    notApplicable =
      d.amount_check === "NOT_APPLICABLE";

  } else if (
    rule === "R4_STALE_CUSTOMER_ACTIVITY"
  ) {
    pass =
      d.activity_check === "PASS" &&
      d.last_contacted_property_returned === true &&
      validDay(d.last_contacted_date) &&
      Number.isFinite(
        d.days_since_recorded_contact
      ) &&
      d.days_since_recorded_contact >= 0 &&
      d.days_since_recorded_contact <=
        d.activity_threshold_days;

    notApplicable =
      d.activity_check === "NOT_APPLICABLE";

  } else if (
    rule === "R5_CLOSED_WON_HANDOFF"
  ) {
    pass =
      d.handoff_applicable === true &&
      d.handoff_check === "PASS" &&
      d.handoff_status_normalized === "accepted" &&
      Array.isArray(d.handoff_gaps) &&
      d.handoff_gaps.length === 0 &&
      validDay(
        d.handoff_kickoff_calendar_date
      ) &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        String(d.handoff_owner_email ?? "")
      ) &&
      String(
        d.handoff_summary ?? ""
      ).trim().length >= 30;

    notApplicable =
      d.handoff_check === "NOT_APPLICABLE";
  }

  if (pass) {
    return {
      status: "VERIFIED_CLEARED",
      note:
        "Fresh CRM values pass this configured rule; not independent proof of business completion."
    };
  }

  if (notApplicable) {
    return {
      status: "SCOPE_CHANGED_REVIEW",
      note:
        "Rule no longer applies. A stage change is not automatically a verified correction."
    };
  }

  return {
    status: "UNVERIFIED_REVIEW",
    note:
      "Finding disappeared but rule-specific pass evidence is absent; do not close it."
  };
}

const evidence = d =>
  d
    ? Object.fromEntries([
        "stage_id",
        "owner_id",
        "close_date_in_reporting_zone",
        "amount",
        "last_contacted_at",
        "last_contacted_date",
        "days_since_recorded_contact",
        "activity_check",
        "handoff_owner_email",
        "handoff_kickoff_calendar_date",
        "handoff_status_normalized",
        "handoff_check",
        "handoff_gaps",
        "source_updated_at"
      ].map(key => [key, d[key] ?? null]))
    : null;

const priorRows = new Map(
  (previous || baseline).deals.map(
    d => [d.deal_id, d]
  )
);

const ledger = {};
const events = [];

for (const [key, seed] of seeds) {
  const old = oldLedger[key];
  const finding = active.get(key);
  const d = rows.get(seed.deal_id);

  let result;

  if (finding) {
    result = {
      status: old && clear(old.status)
        ? "REOPENED"
        : old
          ? "STILL_OPEN"
          : firstRun
            ? "BASELINE_OPEN"
            : "NEW_FINDING",

      note:
        "Current source snapshot still emits this rule finding."
    };
  } else {
    result = verify(d, seed.rule_id);

    if (
      result.status === "VERIFIED_CLEARED" &&
      old &&
      clear(old.status)
    ) {
      result.status = "REMAINS_CLEAR";
    }
  }

  const entry = {
    key,
    deal_id: seed.deal_id,
    deal_name: d?.deal_name || seed.deal_name,
    rule_id: seed.rule_id,

    first_seen_at:
      old?.first_seen_at ||
      baseline.read.observed_at,

    last_seen_at: finding
      ? current.read.observed_at
      : old?.last_seen_at ||
        baseline.read.observed_at,

    cleared_at:
      result.status === "VERIFIED_CLEARED"
        ? current.read.observed_at
        : result.status === "REMAINS_CLEAR"
          ? old.cleared_at
          : null,

    status: result.status
  };

  // A finding introduced after baseline gets
  // its own first-seen timestamp.
  if (
    !old &&
    !firstRun &&
    finding &&
    !baseline.findings.some(f => f.key === key)
  ) {
    entry.first_seen_at =
      current.read.observed_at;
  }

  ledger[key] = entry;

  events.push({
    ...entry,
    note: result.note,
    before: evidence(
      priorRows.get(seed.deal_id)
    ),
    after: evidence(d)
  });
}

const summary = {
  baseline_created: firstRun,
  baseline_findings:
    baseline.findings.length,

  previous_open_findings:
    previous
      ? previous.findings.length
      : null,

  current_open_findings:
    current.findings.length,

  verified_cleared_this_run:
    events.filter(
      e => e.status === "VERIFIED_CLEARED"
    ).length,

  reopened_this_run:
    events.filter(
      e => e.status === "REOPENED"
    ).length,

  new_findings:
    events.filter(
      e => e.status === "NEW_FINDING"
    ).length,

  unverified_cases:
    events.filter(
      e => [
        "MISSING_FROM_READ",
        "SCOPE_CHANGED_REVIEW",
        "UNVERIFIED_REVIEW"
      ].includes(e.status)
    ).length
};

const safe = value =>
  String(value ?? "not available")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\\`*_{}\[\]<>#|]/g, "");

const markdown = [
  "# CRM resolution verification",
  "",
  `**${summary.current_open_findings} open findings; ${summary.verified_cleared_this_run} newly verified cleared; ${summary.unverified_cases} cases require review.**`,
  `Run: ${current.read.run_id}; baseline: ${baseline.read.run_id}; source HTTP Date: ${current.read.http_date}.`,

  firstRun
    ? "Baseline captured now. No historical resolutions have been inferred."
    : "Compared with the saved prior snapshot using the same policy and evaluation date.",

  "",
  "| Deal | Rule | Result |",
  "|---|---|---|",

  ...events.map(e =>
    `| ${safe(e.deal_name)} | ${e.rule_id} | ${e.status} |`
  ),

  "",
  "Verified cleared means current CRM fields pass the configured rule, not proof of real-world completion or authorized handoff approval.",
  "Missing deals, changed applicability, grace periods and missing pass evidence do not count as resolutions.",
  "Unpin source and validation nodes; execute the whole workflow once at a time. HTTP Date and run evidence reject old/reused responses within the configured checks, not every possible cache or source-index delay."
].join("\n");

const report = {
  schema: "CRM_RESOLUTION_V1",
  run_id: current.read.run_id,
  read: current.read,
  context: current.context,
  summary,
  events
};

return [{
  json: {
    tracker_id: TRACKER,

    payload_json: JSON.stringify({
      baseline,
      latest: {
        snapshot: current,
        ledger
      }
    }),

    run_id: current.read.run_id,
    report_json: JSON.stringify(report),
    resolution_markdown: markdown
  }
}];