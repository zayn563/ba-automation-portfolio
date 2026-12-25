// Normal Code node: JavaScript / Run Once for All Items.
// Main input: AI Agent.

const prepared =
  $("Prepare AI Investigation").first().json;

const bundle = prepared.evidence_bundle;
const inputs = $input.all();

const fail = message => {
  throw new Error("AI validation failed: " + message);
};

if (inputs.length !== 1) {
  fail("Expected one Agent output item.");
}

const result = inputs[0].json;

const age =
  Date.now() -
  Date.parse(bundle?.evidence?.E1?.read?.observed_at);

if (
  bundle?.schema !== "CRM_AI_EVIDENCE_V1" ||
  bundle.run_id !== String($execution.id) ||
  prepared.run_id !== bundle.run_id ||
  prepared.deal_id !== bundle.deal_id ||
  bundle.evidence.E1.read.run_id !== bundle.run_id ||
  bundle.evidence.E1.deal_id !== bundle.deal_id ||
  bundle.evidence.E1.read.complete_page !== true ||
  !Number.isFinite(age) ||
  age < -15000 ||
  age > 300000
) {
  fail(
    "Fresh, complete evidence from this execution is required. Execute the whole workflow unpinned."
  );
}

// Compare JSON independently of object-key order.
function canonical(value) {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(k => [k, canonical(value[k])])
    );
  }

  return value;
}

const equal = (a, b) =>
  JSON.stringify(canonical(a)) ===
  JSON.stringify(canonical(b));

// Support direct JSON and n8n's single-response wrapper.
function unwrap(value) {
  for (let depth = 0; depth < 6; depth++) {
    if (typeof value === "string") {
      value = JSON.parse(value);
      continue;
    }

    if (Array.isArray(value)) {
      if (value.length !== 1) {
        throw new Error("Ambiguous tool responses.");
      }

      value = value[0];
      continue;
    }

    if (value && typeof value === "object") {
      if (value.schema === "CRM_AI_EVIDENCE_V1") {
        return value;
      }

      if (
        Object.keys(value).length === 1 &&
        Object.hasOwn(value, "response")
      ) {
        value = value.response;
        continue;
      }
    }

    throw new Error("Unrecognized tool observation.");
  }

  throw new Error(
    "Tool observation is nested too deeply."
  );
}

// Validate tool provenance.
const steps = result.intermediateSteps;

if (!Array.isArray(steps) || !steps.length) {
  fail(
    "No tool calls. Enable Return Intermediate Steps."
  );
}

if (
  steps.some(
    s => s.action?.tool !== "read_crm_evidence"
  )
) {
  fail("Unexpected tool in the investigation.");
}

const toolMatched = steps.some(step => {
  const input = step.action.toolInput;

  const selected =
    typeof input === "string"
      ? input
      : input?.input;

  if (
    typeof selected !== "string" ||
    selected.trim() !== bundle.deal_id
  ) {
    return false;
  }

  try {
    return equal(
      unwrap(step.observation),
      bundle
    );
  } catch {
    return false;
  }
});

if (!toolMatched) {
  fail(
    "No selected-deal tool response matches the prepared evidence."
  );
}

// Parse the model output.
let answer;

if (
  typeof result.output !== "string" ||
  result.output.length > 16000
) {
  fail(
    "Expected a JSON answer under 16000 characters."
  );
}

try {
  answer = JSON.parse(
    result.output
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
  );
} catch {
  fail("Agent output is not valid JSON.");
}

if (
  !answer ||
  Array.isArray(answer) ||
  typeof answer !== "object"
) {
  fail("Expected a JSON object.");
}

if (
  answer.run_id !== bundle.run_id ||
  answer.deal_id !== bundle.deal_id ||
  answer.evidence_receipt !== bundle.evidence_receipt ||
  answer.root_cause_status !== "NOT_ESTABLISHED"
) {
  fail(
    "Run, deal, evidence receipt or root-cause marker does not match."
  );
}

const expectedRules =
  bundle.evidence.E2.current_rule_ids;

if (
  !Array.isArray(answer.rule_ids) ||
  answer.rule_ids.some(v => typeof v !== "string") ||
  !equal(
    [...answer.rule_ids].sort(),
    [...expectedRules].sort()
  )
) {
  fail(
    "AI changed the current finding rule IDs."
  );
}

// Build the factual summary from rule output.
const ev = bundle.evidence;
const checks = ev.E2.checks;
const fields = ev.E3;
const context = ev.E1.context;

const summary = [
  `Current findings: ${
    expectedRules.join(", ") || "None"
  }.`
];

if (checks.overdue_check === "FAIL") {
  if (
    !Number.isInteger(fields.days_overdue) ||
    fields.days_overdue <= 0
  ) {
    fail("Inconsistent overdue evidence.");
  }

  summary.push(
    `Close date ${fields.close_date_in_reporting_zone} is ${fields.days_overdue} calendar days before evaluation date ${context.evaluation_date}.`
  );
}

if (checks.owner_check === "PASS") {
  summary.push("The sales-owner check passes.");
}

if (checks.owner_check === "FAIL") {
  summary.push(
    "The sales-owner check fails: the mapped open deal has no assigned sales owner."
  );
}

if (checks.amount_check === "PASS") {
  summary.push(
    "The required-amount check passes."
  );
}

if (checks.amount_check === "FAIL") {
  summary.push(
    "The required-amount check fails under the configured demo policy."
  );
}

const limit = context.activity_threshold_days;
let activitySummary;

if (
  checks.activity_check === "GRACE_PERIOD_NO_CONTACT"
) {
  const days =
    fields.deal_age_without_recorded_contact;

  if (
    !Number.isInteger(limit) ||
    limit < 0 ||
    !Number.isInteger(days) ||
    days < 0 ||
    days > limit ||
    fields.last_contacted_date !== null
  ) {
    fail(
      "Inconsistent contact grace-period evidence."
    );
  }

  activitySummary =
    `No last-contacted date is recorded in the fetched field. Creation age is ${days} calendar days at evaluation, within the ${limit}-day grace period. The grace period has not expired. This is not evidence of recent customer contact.`;

} else if (checks.activity_check === "PASS") {
  activitySummary =
    `The recorded-contact check passes. Last-contacted date: ${fields.last_contacted_date}; calendar days since recorded contact: ${fields.days_since_recorded_contact}. This timestamp is a contact proxy, not proof of a customer reply.`;

} else if (checks.activity_check === "FAIL") {
  activitySummary =
    `The recorded-contact check fails. Reason: ${fields.activity_failure_reason || "See rule evidence"}. The rule does not establish why contact is missing or old.`;

} else if (
  checks.activity_check === "NOT_APPLICABLE"
) {
  activitySummary =
    "The open-deal customer-activity check is not applicable.";

} else {
  activitySummary =
    "Customer-activity evidence requires review; no pass or recent engagement is inferred.";
}

summary.push(activitySummary);

if (
  checks.handoff_check === "NOT_APPLICABLE"
) {
  summary.push(
    "The Closed Won onboarding-handoff check is not applicable to this deal's current stage."
  );

} else if (checks.handoff_check === "PASS") {
  summary.push(
    "The configured onboarding-handoff check passes. This does not independently establish authorized sign-off or completed delivery."
  );

} else {
  summary.push(
    `Onboarding-handoff check: ${checks.handoff_check}. See its gaps and rule evidence.`
  );
}

if (checks.review_notes?.length) {
  summary.push(
    "Some checks require review; see review_notes in the evidence."
  );
}

const ruleSummary = summary.join(" ");

// Determine clean status from source checks, not AI wording.
const rawAnswer = answer;

const cleanCase =
  expectedRules.length === 0 &&
  Array.isArray(checks.review_notes) &&
  checks.review_notes.length === 0 &&
  [
    "NO_ISSUES_IN_APPLICABLE_CHECKS",
    "SKIPPED_CLOSED_LOST"
  ].includes(checks.check_status) &&
  [
    checks.owner_check,
    checks.overdue_check,
    checks.amount_check,
    checks.activity_check,
    checks.handoff_check
  ].every(
    status =>
      [
        "PASS",
        "NOT_APPLICABLE",
        "GRACE_PERIOD_NO_CONTACT"
      ].includes(status)
  );

if (cleanCase) {
  // Clean deals do not need invented questions or corrective work.
  // Preserve the original response separately for audit.
  answer = {
    run_id: bundle.run_id,
    deal_id: bundle.deal_id,
    evidence_receipt: bundle.evidence_receipt,

    rule_ids: [],
    root_cause_status: "NOT_ESTABLISHED",
    explanation: ruleSummary,
    evidence_ids: ["E2", "E3"],

    unknowns: [],
    options: [],
    recommended_option_id: null,

    next_action:
      "No corrective action is required under the configured checks. Continue routine monitoring."
  };

} else {
  // Finding/review cases retain strict draft validation.
  const text = (value, max) =>
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= max;

  if (!text(answer.explanation, 2400)) {
    fail(
      "explanation must be non-empty text of at most 2400 characters."
    );
  }

  if (!text(answer.next_action, 1200)) {
    fail(
      "next_action must be non-empty text of at most 1200 characters for a finding or review case."
    );
  }

  if (
    !Array.isArray(answer.unknowns) ||
    answer.unknowns.length < 1 ||
    answer.unknowns.length > 5 ||
    !answer.unknowns.every(v => text(v, 700))
  ) {
    fail(
      "unknowns must contain 1 to 5 non-empty questions for a finding or review case."
    );
  }

  if (
    !Array.isArray(answer.evidence_ids) ||
    !answer.evidence_ids.length ||
    !answer.evidence_ids.every(
      id =>
        typeof id === "string" &&
        Object.hasOwn(bundle.evidence, id)
    )
  ) {
    fail("Invalid evidence references.");
  }

  if (
    !Array.isArray(answer.options) ||
    answer.options.length !== 2 ||
    answer.options[0]?.id !== "A" ||
    answer.options[1]?.id !== "B" ||
    !answer.options.every(
      o =>
        [o.action, o.benefit, o.tradeoff]
          .every(v => text(v, 900))
    ) ||
    !["A", "B"].includes(
      answer.recommended_option_id
    )
  ) {
    fail(
      "Expected options A/B and a matching recommendation for a finding or review case."
    );
  }
}

// Limited content-review checks.
const flags = [];

const normalize = value =>
  String(value)
    .normalize("NFKC")
    .replace(/[\u2010-\u2015]/g, "-");

const claims = [
  answer.explanation,
  ...answer.options.flatMap(
    o => [o.benefit, o.tradeoff]
  )
].map(normalize).join(" ");

const prose = [
  claims,
  answer.next_action,
  ...answer.options.map(o => o.action)
].map(normalize).join(" ");

if (
  /\brevenue\s+recognition\b|\b(?:increase|decrease|delay|accelerate|lost|loss|save|saving)\w*\s+(?:\w+\s+){0,3}(?:revenue|profit|money|costs?)\b/i.test(
    prose
  )
) {
  flags.push(
    "UNSUPPORTED_FINANCIAL_IMPACT_LANGUAGE"
  );
}

if (
  checks.activity_check === "GRACE_PERIOD_NO_CONTACT" &&
  /\bgrace[ -]+period\s+(?:(?:has|have|is|was|had)\s+)?(?:already\s+)?(?:expired|ended|over)\b/i.test(
    claims
  )
) {
  flags.push(
    "AI_GRACE_PERIOD_INTERPRETATION_CONTRADICTS_RULE_OUTPUT"
  );
}

if (
  checks.overdue_check === "FAIL" &&
  /\bdays?\s+(?:past|after)\s+(?:the\s+)?evaluation\s+date\b/i.test(
    normalize(answer.explanation)
  )
) {
  flags.push(
    "AI_DATE_DIRECTION_REQUIRES_REVISION"
  );
}

function proposesRecordChange(value) {
  const s = normalize(value).toLowerCase();

  const clause =
    /(?:^|[.;,]\s*|\bthen\s+|\band\s+)(?:please\s+)?(?:update|change|edit|set|move|mark|reassign)\b[^.;]{0,120}\b(?:date|stage|status|closed|won|lost|owner|amount)\b/i;

  const closeDeal =
    /(?:^|[.;,]\s*|\bthen\s+|\band\s+)(?:please\s+)?close\s+(?:(?:the|this|that)\s+)?deal\b/i;

  const delegated =
    /^(?:ask|tell|instruct)\b(?:(?!\b(?:whether|if|confirm|check|review)\b).){0,100}\bto\s+(?:(?:update|change|edit|set|move|mark|reassign)\b.{0,80}\b(?:date|stage|status|closed|won|lost|owner|amount)\b|close\s+(?:the\s+)?deal\b)/i;

  return (
    clause.test(s) ||
    closeDeal.test(s) ||
    delegated.test(s)
  );
}

if (
  [
    answer.next_action,
    ...answer.options.map(o => o.action)
  ].some(proposesRecordChange)
) {
  flags.push(
    "RECORD_CHANGE_PROPOSAL_REQUIRES_HUMAN_CONFIRMATION"
  );
}

const contentStatus =
  flags.length
    ? "REVISION_REQUIRED"
    : "HUMAN_REVIEW_REQUIRED";

const safe = value =>
  String(value ?? "not available")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/([\\`*_{}\[\]#|])/g, "\\$1");

const markdown = [
  "# CRM AI investigation",
  "",

  `Deal: ${safe(prepared.deal_name)} (${bundle.deal_id})`,

  `Run: ${bundle.run_id}; observed: ${ev.E1.read.observed_at}.`,

  `Evaluation: ${context.evaluation_date} (${context.evaluation_mode}).`,

  `Content review: ${contentStatus}. Recommendations are unapproved.`,

  `Review flags: ${
    flags.join(", ") ||
    "None detected by the limited text checks"
  }.`,

  "",
  "## Rule-based factual summary",
  "",

  ruleSummary,

  "",

  "This summary is generated from rule output. The original model response remains in raw_ai_answer for audit.",

  "",
  "## Deterministic evidence",
  "",

  "```json",
  JSON.stringify(ev, null, 2),
  "```",

  ...(cleanCase
    ? [
        "",
        "## Selected-deal outcome",
        "",
        answer.next_action,

        "The selected deal has no current findings or data-review notes. AI corrective proposals are withheld; the raw response is retained for audit."
      ]
    : [
        "",
        "## AI investigation draft — human review required",
        "",

        `Cited evidence: ${answer.evidence_ids.join(", ")}. Root cause: NOT_ESTABLISHED.`,

        "",
        "### Questions to confirm",
        "",

        ...answer.unknowns.map(
          v => "- " + safe(v)
        ),

        "",
        "### Proposed options — unapproved",
        "",

        "| Option | Action | Benefit | Tradeoff |",
        "|---|---|---|---|",

        ...answer.options.map(
          o =>
            `| ${o.id} | ${safe(o.action)} | ${safe(o.benefit)} | ${safe(o.tradeoff)} |`
        ),

        "",

        `AI recommends: ${answer.recommended_option_id}.`,

        `Proposed next action: ${safe(answer.next_action)}`
      ]),

  "",

  "Tool provenance, response structure and rule IDs were checked. Text checks are limited and do not prove every AI question or recommendation is correct.",

  "The tool read the current-execution snapshot; it did not make another HubSpot request. This branch performed no CRM updates or message sending."
].join("\n");

return [{
  json: {
    // Keep V3 for compatibility with Build Business Reports.
    schema: "CRM_AI_INVESTIGATION_V3",
    validator_version: "4",

    run_id: bundle.run_id,
    deal_id: bundle.deal_id,

    validation_status:
      "STRUCTURE_AND_TOOL_EVIDENCE_CHECKED",

    tool_evidence_matched: true,
    current_rule_ids: expectedRules,

    summary_source:
      "DETERMINISTIC_RULE_OUTPUT",

    rule_summary: ruleSummary,
    activity_summary: activitySummary,

    content_review_status: contentStatus,
    content_review_flags: flags,

    human_review_required: true,
    recommendations_approved: false,

    clean_case: cleanCase,

    ai_answer_source:
      cleanCase
        ? "DETERMINISTIC_CLEAN_CASE"
        : "MODEL_DRAFT",

    raw_ai_answer: rawAnswer,
    ai_answer: answer,
    evidence_bundle: bundle,
    ai_investigation_markdown: markdown
  }
}];