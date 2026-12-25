// Read-only evidence tool.
// The AI supplies the selected deal ID through query.
// Return a single string.

const prepared =
  $("Prepare AI Investigation").first().json;

const bundle = prepared.evidence_bundle;

const age =
  Date.now() -
  Date.parse(bundle.evidence.E1.read.observed_at);

if (
  bundle.run_id !== String($execution.id) ||
  !Number.isFinite(age) ||
  age < -15000 ||
  age > 300000
) {
  throw new Error(
    "Evidence is not from a recent read in this execution. Execute the complete workflow."
  );
}

if (
  typeof query !== "string" ||
  query.trim() !== prepared.deal_id
) {
  throw new Error(
    "Pass only the selected deal ID as a plain string. Other deals are outside this investigation."
  );
}

return JSON.stringify(bundle);