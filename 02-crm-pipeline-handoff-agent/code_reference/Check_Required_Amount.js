// JavaScript / Run Once for All Items.
// Connect after Check Owner and Close Date.

// Demo policy: Qualified To Buy requires an amount greater than zero.
const REQUIRED_STAGES = new Set(["qualifiedtobuy"]);
const CLOSED_STAGES = new Set(["closedwon", "closedlost"]);
const POLICY = "R3_POSITIVE_AMOUNT_QUALIFIED_V1";

return $input.all().map((item, index) => {
  const d = item.json;

  if (
    !d.deal_id ||
    !Array.isArray(d.findings) ||
    !Array.isArray(d.review_notes) ||
    !Object.hasOwn(d, "amount_raw") ||
    !Object.hasOwn(d, "amount_parse_status") ||
    ![
      "ISSUES_FOUND",
      "NO_ISSUES_IN_TWO_CHECKS",
      "NEEDS_REVIEW",
      "SKIPPED_CLOSED"
    ].includes(d.check_status) ||
    d.findings.some(f => f.rule_id === "R3_REQUIRED_AMOUNT")
  ) {
    throw new Error(
      "Connect this node directly after Check Owner and Close Date."
    );
  }

  const findings = [...d.findings];
  const notes = [...d.review_notes];
  const closed = CLOSED_STAGES.has(d.stage_id);

  let amountCheck = "NOT_APPLICABLE";
  let invalidAmount = null;
  let reason = null;

  if (!closed && REQUIRED_STAGES.has(d.stage_id)) {
    const missing =
      d.amount_raw == null ||
      String(d.amount_raw).trim() === "";

    const numeric =
      d.amount_parse_status === "parsed" &&
      typeof d.amount === "number" &&
      Number.isFinite(d.amount);

    reason = missing
      ? "MISSING"
      : !numeric
        ? "INVALID_NUMBER"
        : d.amount <= 0
          ? "NON_POSITIVE"
          : null;

    invalidAmount = reason !== null;
    amountCheck = invalidAmount ? "FAIL" : "PASS";

    if (invalidAmount) {
      findings.push({
        rule_id: "R3_REQUIRED_AMOUNT",
        field: "amount",
        observed_value: d.amount_raw,
        reason,
        recommended_action:
          "Sales owner should confirm the commercial value and enter an evidence-backed positive amount. If zero-value deals are legitimate, Sales Operations must document a policy exception; do not invent a placeholder amount."
      });
    }
  } else if (!closed) {
    amountCheck = "NEEDS_REVIEW";
    notes.push(
      "Amount policy is not mapped for this stage; confirm applicability."
    );
  }

  return {
    json: {
      ...d,
      amount_policy: POLICY,
      amount_check: amountCheck,
      invalid_required_amount: invalidAmount,
      amount_failure_reason: reason,
      findings,
      finding_count: findings.length,
      review_notes: notes,

      check_status: closed
        ? "SKIPPED_CLOSED"
        : notes.length
          ? "NEEDS_REVIEW"
          : findings.length
            ? "ISSUES_FOUND"
            : "NO_ISSUES_IN_THREE_CHECKS"
    },
    pairedItem: { item: index }
  };
});