// n8n Code node: JavaScript, Run Once for All Items.

// Test configuration
const REPORTING_TIME_ZONE = "Asia/Karachi";
const AS_OF_DATE = "2026-12-21"; // Set to null later for live dates.

// Only the stage IDs used by our current test deals are mapped.
// Other stages require review until we verify their pipeline metadata.
const OPEN_STAGES = new Set(["qualifiedtobuy"]);
const CLOSED_STAGES = new Set(["closedwon", "closedlost"]);

const text = value =>
  value == null ? "" : String(value).trim();

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: REPORTING_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

// Convert a timestamp to a calendar date in our reporting timezone.
function calendarDay(date) {
  const parts = Object.fromEntries(
    dayFormatter.formatToParts(date).map(p => [p.type, p.value])
  );

  return parts.year + "-" + parts.month + "-" + parts.day;
}

// Validate a YYYY-MM-DD calendar date.
function validDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(value + "T00:00:00Z");

  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

// Accept a date-only value or an ISO timestamp with a timezone.
function closeDay(value) {
  const raw = text(value);

  if (!raw) {
    return { day: null, status: "missing" };
  }

  if (validDay(raw)) {
    return { day: raw, status: "valid" };
  }

  if (
    !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(raw) ||
    !validDay(raw.slice(0, 10))
  ) {
    return { day: null, status: "invalid" };
  }

  const date = new Date(raw);

  return Number.isFinite(date.getTime())
    ? { day: calendarDay(date), status: "valid" }
    : { day: null, status: "invalid" };
}

const evaluationDate = AS_OF_DATE === null
  ? calendarDay(new Date())
  : AS_OF_DATE;

if (!validDay(evaluationDate)) {
  throw new Error(
    "AS_OF_DATE must be null or a valid YYYY-MM-DD date."
  );
}

return $input.all().map((item, index) => {
  const d = item.json;

  // Ensure this node receives normalized deal records.
  if (
    !text(d.deal_id) ||
    !Object.hasOwn(d, "owner_id") ||
    !Object.hasOwn(d, "close_date")
  ) {
    throw new Error(
      "Expected normalized deals. Connect this node after Normalize CRM Deals."
    );
  }

  const stage = text(d.stage_id);
  const findings = [];
  const reviewNotes = [];

  const closed = CLOSED_STAGES.has(stage);
  const knownOpen = OPEN_STAGES.has(stage);

  let ownerCheck = "NOT_EVALUATED";
  let overdueCheck = "NOT_EVALUATED";
  let missingOwner = null;
  let overdue = null;
  let dueDate = null;
  let daysOverdue = null;

  if (closed) {
    // These two rules only apply to open deals.
    ownerCheck = "NOT_APPLICABLE";
    overdueCheck = "NOT_APPLICABLE";
  } else if (!knownOpen) {
    reviewNotes.push(
      "Unmapped stage: confirm its open/closed status before evaluating."
    );
  } else {
    // Rule 1: Missing owner
    missingOwner = text(d.owner_id) === "";
    ownerCheck = missingOwner ? "FAIL" : "PASS";

    if (missingOwner) {
      findings.push({
        rule_id: "R1_MISSING_OWNER",
        field: "owner_id",
        observed_value: d.owner_id,
        recommended_action:
          "Sales Operations should assign the responsible sales owner."
      });
    }

    // Rule 2: Overdue close date
    const parsed = closeDay(d.close_date);
    dueDate = parsed.day;

    if (parsed.status !== "valid") {
      overdueCheck = "NEEDS_REVIEW";

      reviewNotes.push(
        "Close date is " + parsed.status +
        "; overdue status cannot be assessed."
      );
    } else {
      // Due today is not overdue.
      overdue = dueDate < evaluationDate;
      overdueCheck = overdue ? "FAIL" : "PASS";

      daysOverdue = overdue
        ? (
            Date.parse(evaluationDate + "T00:00:00Z") -
            Date.parse(dueDate + "T00:00:00Z")
          ) / 86400000
        : 0;

      if (overdue) {
        findings.push({
          rule_id: "R2_OVERDUE_CLOSE_DATE",
          field: "close_date",
          observed_value: d.close_date,
          recommended_action:
            "Sales owner should confirm deal status and update the expected close date if appropriate."
        });
      }
    }
  }

  const checkStatus = closed
    ? "SKIPPED_CLOSED"
    : reviewNotes.length
      ? "NEEDS_REVIEW"
      : findings.length
        ? "ISSUES_FOUND"
        : "NO_ISSUES_IN_TWO_CHECKS";

  return {
    json: {
      ...d,
      evaluation_date: evaluationDate,
      evaluation_mode:
        AS_OF_DATE === null ? "LIVE_DATE" : "FIXED_TEST_DATE",
      reporting_time_zone: REPORTING_TIME_ZONE,
      close_date_in_reporting_zone: dueDate,
      missing_owner: missingOwner,
      overdue_close_date: overdue,
      days_overdue: daysOverdue,
      owner_check: ownerCheck,
      overdue_check: overdueCheck,
      finding_count: findings.length,
      findings,
      review_notes: reviewNotes,
      check_status: checkStatus
    },
    pairedItem: { item: index }
  };
});