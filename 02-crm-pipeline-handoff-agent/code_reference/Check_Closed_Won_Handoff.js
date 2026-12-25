// Connect after Check Stale Customer Activity.
// Closed Won requires owner email, kickoff, summary and recorded acceptance.

const POLICY = "R5_CLOSED_WON_HANDOFF_V1";

const FIELDS = [
  "onboarding_owner_email",
  "onboarding_kickoff_date",
  "onboarding_handoff_summary",
  "onboarding_handoff_status"
];

const text = v => String(v ?? "").trim();

// Kickoff is a date-only property.
function dateOnly(value) {
  const raw = text(value);
  let day = raw;

  if (/^\d{13}$/.test(raw)) {
    const d = new Date(Number(raw));

    if (
      !Number.isFinite(d.getTime()) ||
      d.toISOString().slice(11) !== "00:00:00.000Z"
    ) {
      return null;
    }

    day = d.toISOString().slice(0, 10);
  } else if (
    /^\d{4}-\d{2}-\d{2}T00:00:00(?:\.0+)?Z$/i.test(raw)
  ) {
    day = raw.slice(0, 10);
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;

  const d = new Date(day + "T00:00:00Z");

  return Number.isFinite(d.getTime()) &&
    d.toISOString().slice(0, 10) === day
      ? day
      : null;
}

return $input.all().map((item, index) => {
  const d = item.json;

  if (
    !d.deal_id ||
    !d.activity_policy ||
    !Array.isArray(d.findings) ||
    !Array.isArray(d.review_notes) ||
    !d.handoff_properties_returned ||
    ![
      "handoff_owner_email",
      "handoff_kickoff_date",
      "handoff_summary",
      "handoff_status"
    ].every(k => Object.hasOwn(d, k)) ||
    ![
      "ISSUES_FOUND",
      "NO_ISSUES_IN_FOUR_CHECKS",
      "NEEDS_REVIEW",
      "SKIPPED_CLOSED"
    ].includes(d.check_status) ||
    d.findings.some(
      f => f.rule_id === "R5_CLOSED_WON_HANDOFF"
    )
  ) {
    throw new Error(
      "Update normalization and connect after Check Stale Customer Activity."
    );
  }

  const findings = [...d.findings];
  const notes = [...d.review_notes];
  const gaps = [];

  const won = d.stage_id === "closedwon";
  const lost = d.stage_id === "closedlost";
  const state = text(d.handoff_status).toLowerCase();

  let check = "NOT_APPLICABLE";
  let kickoff = null;

  if (won) {
    const unreturned = FIELDS.filter(
      k => d.handoff_properties_returned[k] !== true
    );

    if (unreturned.length) {
      check = "NEEDS_REVIEW";

      notes.push(
        "Handoff properties were not returned: " +
        unreturned.join(", ") +
        ". Verify property names and the read request."
      );
    } else {
      const email = text(d.handoff_owner_email);

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        gaps.push({
          field: FIELDS[0],
          reason: email ? "INVALID_EMAIL_FORMAT" : "MISSING"
        });
      }

      kickoff = dateOnly(d.handoff_kickoff_date);

      if (!kickoff) {
        gaps.push({
          field: FIELDS[1],
          reason: text(d.handoff_kickoff_date)
            ? "INVALID_DATE"
            : "MISSING"
        });
      }

      const summary = text(d.handoff_summary);

      if (
        summary.length < 30 ||
        /^(tbd|n\/?a|none|pending|unknown)[.!]?$/i.test(summary)
      ) {
        gaps.push({
          field: FIELDS[2],
          reason: "MISSING_OR_TOO_SHORT"
        });
      }

      const unknownState =
        state &&
        !["pending", "ready", "accepted"].includes(state);

      if (unknownState) {
        notes.push(
          "Unrecognized handoff status; confirm its internal option value: " +
          state
        );
      } else if (state !== "accepted") {
        gaps.push({
          field: FIELDS[3],
          reason: "NOT_ACCEPTED"
        });
      }

      const structuralGaps = gaps.some(
        g => g.field !== FIELDS[3]
      );

      check = unknownState
        ? "NEEDS_REVIEW"
        : structuralGaps
          ? "FAIL"
          : gaps.length
            ? "AWAITING_ACCEPTANCE"
            : "PASS";

      if (gaps.length) {
        findings.push({
          rule_id: "R5_CLOSED_WON_HANDOFF",
          field: "onboarding_handoff",

          observed_value: {
            owner_email: d.handoff_owner_email,
            kickoff_date: d.handoff_kickoff_date,
            summary: d.handoff_summary,
            status: d.handoff_status
          },

          reason: structuralGaps
            ? "INCOMPLETE_HANDOFF"
            : "AWAITING_ACCEPTANCE",

          gaps,

          recommended_action:
            "Sales owner should complete the handoff with the onboarding owner. Customer Success should review scope, success criteria, risks and next action, then record acceptance. Accepted status alone must not bypass missing fields."
        });
      }
    }
  } else if (
    !lost &&
    d.stage_id !== "qualifiedtobuy"
  ) {
    check = "NEEDS_REVIEW";

    notes.push(
      "Handoff applicability is not mapped for this stage."
    );
  }

  return {
    json: {
      ...d,
      handoff_policy: POLICY,
      handoff_applicable: won,
      handoff_check: check,
      handoff_status_normalized: state || null,
      handoff_kickoff_calendar_date: kickoff,
      handoff_gaps: gaps,
      findings,
      finding_count: findings.length,
      review_notes: notes,

      check_status: notes.length
        ? "NEEDS_REVIEW"
        : findings.length
          ? "ISSUES_FOUND"
          : lost
            ? "SKIPPED_CLOSED_LOST"
            : "NO_ISSUES_IN_APPLICABLE_CHECKS"
    },

    pairedItem: { item: index }
  };
});