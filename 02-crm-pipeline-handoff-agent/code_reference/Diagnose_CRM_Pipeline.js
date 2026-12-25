// Temporary read-only diagnostic node.
// Mode: Run Once for All Items
// Connect AFTER Build Async Investigation Brief.

// These names must match your existing workflow nodes exactly.
const NAMES = {
  source: "Read HubSpot Deals",
  normalized: "Normalize CRM Deals",
  ownerDate: "Check Owner and Close Date",
  amount: "Check Required Amount",
  activity: "Check Stale Customer Activity",
  final: "Check Closed Won Handoff",
  brief: "Build Async Investigation Brief"
};

const output = [];

const add = (
  check,
  result,
  responsible_node,
  evidence,
  next_action
) => {
  output.push({
    json: {
      check,
      result,
      responsible_node,
      evidence: JSON.stringify(evidence),
      next_action
    }
  });
};

// --------------------------------------------------
// 1. Collect all relevant node outputs centrally.
// --------------------------------------------------

const data = {};

for (const [key, name] of Object.entries(NAMES)) {
  try {
    data[key] = $(name).all().map(item => item.json);
  } catch {
    add(
      "SETUP",
      "NODE_NOT_AVAILABLE",
      name,
      {},
      "Use the exact node name in NAMES and execute the whole workflow."
    );
  }
}

if (output.length) {
  return output;
}

// --------------------------------------------------
// 2. Read the original HubSpot response.
// Supports both normal and full-response HTTP output.
// --------------------------------------------------

const envelope = data.source[0];
const body = envelope?.body ?? envelope;

if (
  data.source.length !== 1 ||
  !Array.isArray(body?.results) ||
  body.results.length !== body.total ||
  body.paging?.next
) {
  add(
    "SOURCE",
    "INCOMPLETE_OR_UNEXPECTED_RESPONSE",
    NAMES.source,
    {
      items: data.source.length,
      total: body?.total
    },
    "Check retrieval/pagination before trusting downstream results."
  );

  return output;
}

const raw = body.results;

// --------------------------------------------------
// 3. Check record coverage across every stage.
// --------------------------------------------------

const stages = [
  "normalized",
  "ownerDate",
  "amount",
  "activity",
  "final"
];

for (const key of stages) {
  const ids = data[key].map(d => String(d.deal_id));

  if (
    ids.length !== raw.length ||
    new Set(ids).size !== ids.length ||
    raw.some(r => !ids.includes(String(r.id)))
  ) {
    add(
      "RECORD_COVERAGE",
      "ROW_OR_ID_MISMATCH",
      NAMES[key],
      {
        source: raw.length,
        actual: ids.length
      },
      "This stage dropped, duplicated or substituted records."
    );
  }
}

if (output.length) {
  return output;
}

if (data.brief.length !== 1) {
  add(
    "BRIEF",
    "UNEXPECTED_ITEM_COUNT",
    NAMES.brief,
    {
      items: data.brief.length
    },
    "The brief should contain one aggregate item."
  );

  return output;
}

const maps = Object.fromEntries(
  stages.map(key => [
    key,
    new Map(
      data[key].map(d => [String(d.deal_id), d])
    )
  ])
);

// --------------------------------------------------
// 4. Helpers for independent source-value checks.
// --------------------------------------------------

const clean = value => {
  if (
    value == null ||
    String(value).trim() === ""
  ) {
    return null;
  }

  return String(value).trim();
};

const validDay = value =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(
    Date.parse(value + "T00:00:00Z")
  ) &&
  new Date(value + "T00:00:00Z")
    .toISOString()
    .slice(0, 10) === value;

function day(value, zone, dateOnly = false) {
  const text = clean(value);

  if (!text) {
    return null;
  }

  if (validDay(text)) {
    return text;
  }

  const iso =
    /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.exec(
      text
    );

  if (
    !/^\d{13}$/.test(text) &&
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

  const date = new Date(
    /^\d{13}$/.test(text)
      ? Number(text)
      : text
  );

  if (!Number.isFinite(date.getTime())) {
    return null;
  }

  if (dateOnly) {
    return date.toISOString().slice(11) ===
      "00:00:00.000Z"
      ? date.toISOString().slice(0, 10)
      : null;
  }

  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    })
      .formatToParts(date)
      .map(part => [part.type, part.value])
  );

  return (
    parts.year +
    "-" +
    parts.month +
    "-" +
    parts.day
  );
}

// --------------------------------------------------
// 5. Independently recount the final findings.
// --------------------------------------------------

const rules = {
  missing_owner_findings: "R1_MISSING_OWNER",
  overdue_findings: "R2_OVERDUE_CLOSE_DATE",
  amount_findings: "R3_REQUIRED_AMOUNT",
  stale_activity_findings: "R4_STALE_CUSTOMER_ACTIVITY",
  handoff_findings: "R5_CLOSED_WON_HANDOFF"
};

if (
  data.final.some(
    d => !Array.isArray(d.findings)
  )
) {
  add(
    "RULE_OUTPUT",
    "MISSING_FINDINGS_ARRAY",
    NAMES.final,
    {},
    "Restore the five-rule output contract."
  );

  return output;
}

const computed = {
  deals_received: data.final.length,

  flagged_deals: data.final.filter(
    d => d.findings.length
  ).length,

  total_findings: data.final.reduce(
    (total, d) => total + d.findings.length,
    0
  ),

  ...Object.fromEntries(
    Object.entries(rules).map(([key, ruleId]) => [
      key,
      data.final.reduce(
        (total, d) =>
          total +
          d.findings.filter(
            finding => finding.rule_id === ruleId
          ).length,
        0
      )
    ])
  )
};

const reported = data.brief[0]?.summary;

const countMismatches = Object.keys(computed)
  .filter(
    key => reported?.[key] !== computed[key]
  );

add(
  "SUMMARY",
  countMismatches.length
    ? "BRIEF_COUNT_MISMATCH"
    : "COUNTS_MATCH_FINDINGS",
  NAMES.brief,
  {
    computed,
    reported,
    mismatched_keys: countMismatches
  },
  countMismatches.length
    ? "Fix aggregation or the connection feeding the brief."
    : "The summary arithmetic matches the findings; inspect the case diagnoses below."
);

// --------------------------------------------------
// 6. Diagnose the corrected test cases.
// DEMO-15 is included as a passing control.
// --------------------------------------------------

for (
  const number of [
    "06",
    "11",
    "14",
    "15",
    "16",
    "17"
  ]
) {
  const prefix = "DEMO-" + number;

  const matches = raw.filter(d =>
    new RegExp(
      "^" + prefix + "\\b",
      "i"
    ).test(
      clean(d.properties?.dealname) || ""
    )
  );

  if (matches.length !== 1) {
    add(
      prefix,
      "FIXTURE_MISSING_OR_DUPLICATE",
      NAMES.source,
      {
        matches: matches.length
      },
      "Confirm a single correctly named demo record."
    );

    continue;
  }

  const sourceRecord = matches[0];
  const id = String(sourceRecord.id);
  const properties = sourceRecord.properties;

  const activityRecord = maps.activity.get(id);
  const finalRecord = maps.final.get(id);

  const contactCase = [
    "11",
    "14"
  ].includes(number);

  const mapping = {
    dealstage: "stage_id",

    ...(contactCase
      ? {
          notes_last_contacted:
            "last_contacted_at"
        }
      : {
          onboarding_owner_email:
            "handoff_owner_email",
          onboarding_kickoff_date:
            "handoff_kickoff_date",
          onboarding_handoff_summary:
            "handoff_summary",
          onboarding_handoff_status:
            "handoff_status"
        })
  };

  const evidence = {
    deal_id: id,
    stage: properties.dealstage,

    source: Object.fromEntries(
      Object.keys(mapping).map(key => [
        key,
        properties[key] ?? null
      ])
    )
  };

  // First check whether required source fields
  // were returned at all.
  const absent = Object.keys(mapping).filter(
    key => !Object.hasOwn(properties, key)
  );

  if (absent.length) {
    add(
      prefix,
      "SOURCE_PROPERTY_NOT_RETURNED",
      NAMES.source,
      {
        ...evidence,
        absent
      },
      "Check the requested property names; do not treat an absent property as a blank value."
    );

    continue;
  }

  // Find the first stage whose field value differs
  // from the original HTTP source.
  const badStage = stages.find(stage =>
    Object.entries(mapping).some(
      ([sourceField, targetField]) =>
        clean(properties[sourceField]) !==
        clean(
          maps[stage].get(id)[targetField]
        )
    )
  );

  if (badStage) {
    const values = maps[badStage].get(id);

    const changed = Object.entries(mapping)
      .filter(
        ([sourceField, targetField]) =>
          clean(properties[sourceField]) !==
          clean(values[targetField])
      );

    add(
      prefix,
      badStage === "normalized"
        ? "NORMALIZATION_MISMATCH"
        : "FIELD_CHANGED_DOWNSTREAM",
      NAMES[badStage],
      {
        ...evidence,

        changed: changed.map(
          ([sourceField, targetField]) => ({
            source_field: sourceField,
            target_field: targetField,
            actual:
              values[targetField] ?? null
          })
        )
      },
      "This is the first stage whose field value differs from the HTTP source."
    );

    continue;
  }

  // Independently assess whether the fetched values
  // satisfy the corrected demo fixture.
  const issues = [];

  if (contactCase) {
    const evaluationDate =
      activityRecord.evaluation_date;

    const zone =
      activityRecord.reporting_time_zone;

    if (
      !validDay(evaluationDate) ||
      !zone ||
      !Number.isFinite(
        activityRecord.activity_threshold_days
      )
    ) {
      add(
        prefix,
        "EVALUATION_CONTEXT_ERROR",
        NAMES.activity,
        {
          ...evidence,
          evalDate: evaluationDate,
          zone
        },
        "Check the evaluation date, reporting timezone and threshold."
      );

      continue;
    }

    const lastContactDay = day(
      properties.notes_last_contacted,
      zone
    );

    evidence.evaluation_date = evaluationDate;
    evidence.last_contact_day = lastContactDay;

    evidence.days_since_contact = lastContactDay
      ? (
          Date.parse(evaluationDate) -
          Date.parse(lastContactDay)
        ) / 86400000
      : null;

    if (!lastContactDay) {
      issues.push(
        "MISSING_OR_INVALID_LAST_CONTACTED"
      );
    } else if (
      lastContactDay > evaluationDate
    ) {
      issues.push(
        "CONTACT_AFTER_FIXED_EVALUATION_DATE"
      );
    } else if (
      evidence.days_since_contact >
      activityRecord.activity_threshold_days
    ) {
      issues.push(
        "LAST_CONTACT_STILL_TOO_OLD"
      );
    }
  } else {
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        clean(
          properties.onboarding_owner_email
        ) || ""
      )
    ) {
      issues.push(
        "MISSING_OR_INVALID_ONBOARDING_OWNER_EMAIL"
      );
    }

    if (
      !day(
        properties.onboarding_kickoff_date,
        "UTC",
        true
      )
    ) {
      issues.push(
        "MISSING_OR_INVALID_KICKOFF_DATE"
      );
    }

    if (
      (
        clean(
          properties.onboarding_handoff_summary
        ) || ""
      ).length < 30
    ) {
      issues.push(
        "HANDOFF_SUMMARY_UNDER_30_CHARACTERS"
      );
    }

    if (
      (
        clean(
          properties.onboarding_handoff_status
        ) || ""
      ).toLowerCase() !== "accepted"
    ) {
      issues.push(
        "HANDOFF_NOT_ACCEPTED"
      );
    }
  }

  const expectedStage = contactCase
    ? "qualifiedtobuy"
    : "closedwon";

  if (
    properties.dealstage !== expectedStage
  ) {
    issues.push(
      "UNEXPECTED_TEST_STAGE"
    );
  }

  if (issues.length) {
    add(
      prefix,
      "SOURCE_VALUES_NOT_CORRECTED_OR_OLD_READ",
      NAMES.source,
      {
        ...evidence,
        issues
      },
      "These fetched values do not match the corrected test fixture. Next isolate saved HubSpot values versus reused/pinned HTTP output; no rule-code bug is established."
    );

    continue;
  }

  // Source values are correct. Check the rule producer.
  const ruleId = contactCase
    ? rules.stale_activity_findings
    : rules.handoff_findings;

  const producer = contactCase
    ? activityRecord
    : finalRecord;

  const passed = contactCase
    ? activityRecord.activity_check === "PASS"
    : finalRecord.handoff_check === "PASS";

  if (
    !passed ||
    producer.findings?.some(
      finding => finding.rule_id === ruleId
    )
  ) {
    add(
      prefix,
      "RULE_OUTPUT_MISMATCH",
      contactCase
        ? NAMES.activity
        : NAMES.final,
      {
        ...evidence,

        check: contactCase
          ? activityRecord.activity_check
          : finalRecord.handoff_check
      },
      "Source values satisfy this demo rule, but its producing node disagrees. Repair that rule node."
    );
  } else if (
    finalRecord.findings.some(
      finding => finding.rule_id === ruleId
    )
  ) {
    add(
      prefix,
      "FINDING_REINTRODUCED_DOWNSTREAM",
      NAMES.final,
      evidence,
      "The rule passed upstream; a later node retained or reintroduced the old finding."
    );
  } else {
    add(
      prefix,
      "PASS",
      contactCase
        ? NAMES.activity
        : NAMES.final,
      evidence,
      "Corrected source values, normalization and rule output agree."
    );
  }
}

// --------------------------------------------------
// 7. Report available read evidence without claiming
// that node output alone proves a fresh network read.
// --------------------------------------------------

add(
  "READ_EVIDENCE",
  "FRESHNESS_NOT_INFERRED_FROM_COUNTS",
  NAMES.source,
  {
    http_date:
      envelope?.headers?.date ??
      envelope?.headers?.Date ??
      null,

    read_meta:
      data.normalized[0]?.read_meta ??
      null
  },
  "This diagnostic compares available node outputs. It cannot by itself prove an unpinned new network request or distinguish unsaved CRM edits from old HTTP input."
);

return output;