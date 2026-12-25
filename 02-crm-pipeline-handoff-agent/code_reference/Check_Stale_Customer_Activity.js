// Connect after Check Required Amount.
// Logged-contact proxy, not proof of a connected conversation.
const LIMIT_DAYS = 14;
const OPEN_STAGES = new Set(["qualifiedtobuy"]);
const CLOSED_STAGES = new Set(["closedwon", "closedlost"]);
const POLICY = "R4_LAST_CONTACTED_GT_14_CALENDAR_DAYS_V1";

const items = $input.all();

if (!items.length) {
  throw new Error("No checked deals received.");
}

const zone = items[0].json.reporting_time_zone;

if (typeof zone !== "string" || !zone) {
  throw new Error("Reporting timezone is required.");
}

const formatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: zone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

const validDay = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const d = new Date(value + "T00:00:00Z");

  return Number.isFinite(d.getTime()) &&
    d.toISOString().slice(0, 10) === value;
};

function toDay(value) {
  const raw = String(value ?? "").trim();

  if (validDay(raw)) return raw;

  const iso =
    /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.exec(raw);

  if (
    !/^\d{13}$/.test(raw) &&
    (
      !iso ||
      !validDay(iso[1]) ||
      +iso[2] > 23 ||
      +iso[3] > 59 ||
      +iso[4] > 59
    )
  ) {
    return null;
  }

  const d = new Date(
    /^\d{13}$/.test(raw) ? Number(raw) : raw
  );

  if (!Number.isFinite(d.getTime())) return null;

  const p = Object.fromEntries(
    formatter.formatToParts(d).map(v => [v.type, v.value])
  );

  return p.year + "-" + p.month + "-" + p.day;
}

const daysBetween = (later, earlier) =>
  (
    Date.parse(later + "T00:00:00Z") -
    Date.parse(earlier + "T00:00:00Z")
  ) / 86400000;

return items.map((item, index) => {
  const d = item.json;

  if (
    !d.deal_id ||
    !d.amount_policy ||
    !Array.isArray(d.findings) ||
    !Array.isArray(d.review_notes) ||
    !Object.hasOwn(d, "last_contacted_at") ||
    !Object.hasOwn(d, "last_contacted_property_returned") ||
    ![
      "ISSUES_FOUND",
      "NO_ISSUES_IN_THREE_CHECKS",
      "NEEDS_REVIEW",
      "SKIPPED_CLOSED"
    ].includes(d.check_status) ||
    d.findings.some(
      f => f.rule_id === "R4_STALE_CUSTOMER_ACTIVITY"
    )
  ) {
    throw new Error(
      "Update normalization and connect this node after Check Required Amount."
    );
  }

  if (
    d.reporting_time_zone !== zone ||
    !validDay(d.evaluation_date)
  ) {
    throw new Error("Invalid evaluation context.");
  }

  const findings = [...d.findings];
  const notes = [...d.review_notes];
  const closed = CLOSED_STAGES.has(d.stage_id);

  let activityCheck = "NOT_APPLICABLE";
  let stale = null;
  let lastDay = null;
  let sinceContact = null;
  let noContactAge = null;
  let reason = null;

  const review = message => {
    activityCheck = "NEEDS_REVIEW";
    notes.push(message);
  };

  if (!closed && !OPEN_STAGES.has(d.stage_id)) {
    review(
      "Contact-activity policy is not mapped for this stage."
    );
  } else if (
    !closed &&
    d.last_contacted_property_returned !== true
  ) {
    review(
      "Last contacted property was not returned. Verify the requested property; do not infer no contact."
    );
  } else if (!closed) {
    const raw = String(d.last_contacted_at ?? "").trim();

    if (raw) {
      lastDay = toDay(raw);

      if (!lastDay || lastDay > d.evaluation_date) {
        review(
          "Last contacted has an invalid or future date relative to the evaluation date."
        );
      } else {
        sinceContact = daysBetween(
          d.evaluation_date,
          lastDay
        );

        stale = sinceContact > LIMIT_DAYS;
        activityCheck = stale ? "FAIL" : "PASS";

        if (stale) {
          reason = "LAST_RECORDED_CONTACT_TOO_OLD";
        }
      }
    } else {
      const createdDay = toDay(d.created_at);

      if (!createdDay || createdDay > d.evaluation_date) {
        review(
          "No recorded contact and missing, invalid or future deal creation date."
        );
      } else {
        noContactAge = daysBetween(
          d.evaluation_date,
          createdDay
        );

        if (noContactAge > LIMIT_DAYS) {
          stale = true;
          activityCheck = "FAIL";
          reason = "NO_RECORDED_CONTACT_AFTER_GRACE";
        } else {
          activityCheck = "GRACE_PERIOD_NO_CONTACT";

          // stale remains null: no proof of recent engagement.
        }
      }
    }

    if (stale === true) {
      findings.push({
        rule_id: "R4_STALE_CUSTOMER_ACTIVITY",
        field: "notes_last_contacted",
        observed_value: d.last_contacted_at,
        reason,
        recommended_action:
          "Sales owner should review the logged contact history and agree a follow-up or status decision. Record only genuine customer activity; an internal note or amount edit must not clear this finding."
      });
    }
  }

  return {
    json: {
      ...d,
      activity_policy: POLICY,
      activity_threshold_days: LIMIT_DAYS,
      activity_check: activityCheck,
      stale_customer_activity: stale,
      last_contacted_date: lastDay,
      days_since_recorded_contact: sinceContact,
      deal_age_without_recorded_contact: noContactAge,
      activity_failure_reason: reason,
      findings,
      finding_count: findings.length,
      review_notes: notes,

      check_status: closed
        ? "SKIPPED_CLOSED"
        : notes.length
          ? "NEEDS_REVIEW"
          : findings.length
            ? "ISSUES_FOUND"
            : "NO_ISSUES_IN_FOUR_CHECKS"
    },
    pairedItem: { item: index }
  };
});