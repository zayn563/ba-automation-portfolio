// Expects one HTTP response containing body, headers and statusCode.

const inputs = $input.all();

if (inputs.length !== 1) {
  throw new Error(
    "Expected one HubSpot response. Check the upstream node."
  );
}

// Bind this source read to the current execution.
const transport = inputs[0].json;
const start = $("Start CRM Read").first().json;
const currentRun = String($execution.id);

const header = name => {
  const pair = Object.entries(
    transport.headers || {}
  ).find(([key]) => key.toLowerCase() === name);

  return pair
    ? String(
        Array.isArray(pair[1])
          ? pair[1][0]
          : pair[1]
      )
    : "";
};

const started = Date.parse(start.read_started_at);
const serverTime = Date.parse(header("date"));
const observed = Date.now();

// Reject failed, clearly old, reused or cached responses.
// Keep the computer clock correct and all source nodes unpinned.
if (
  transport.statusCode !== 200 ||
  String(start.read_run_id) !== currentRun ||
  !Number.isFinite(started) ||
  !Number.isFinite(serverTime) ||
  observed - started < 0 ||
  observed - started > 300000 ||
  serverTime < started - 2000 ||
  serverTime > observed + 5000 ||
  Number(header("age") || 0) > 0
) {
  throw new Error(
    "Fresh-read guard failed. Unpin upstream data, check the computer clock and execute the whole workflow."
  );
}

const readMeta = {
  run_id: currentRun,
  started_at: start.read_started_at,
  observed_at: new Date(observed).toISOString(),
  http_date: new Date(serverTime).toISOString(),
  request_id:
    header("x-hubspot-correlation-id") || null,
  pipeline_id: "default",
  complete_page: true
};

const response = transport.body;

if (
  !response ||
  !Array.isArray(response.results) ||
  !Number.isInteger(response.total) ||
  response.total < 0
) {
  throw new Error(
    "Unexpected HubSpot response: results array and total are required."
  );
}

if (
  response.paging?.next?.after != null ||
  response.results.length !== response.total
) {
  throw new Error(
    "Incomplete retrieval. Add pagination before checking these deals."
  );
}

if (response.results.length === 0) {
  throw new Error(
    "No deals found. This demo expects at least one deal in the default pipeline."
  );
}

const asText = value => {
  if (value == null) return null;

  const text = String(value).trim();
  return text === "" ? null : text;
};

const processedAt = new Date().toISOString();
const seenIds = new Set();

return response.results.map(deal => {
  const id = asText(deal?.id);
  const p = deal?.properties;

  if (
    !id ||
    !p ||
    typeof p !== "object" ||
    Array.isArray(p)
  ) {
    throw new Error(
      "A deal has a missing ID or invalid properties."
    );
  }

  if (seenIds.has(id)) {
    throw new Error(
      "Duplicate deal ID in response: " + id
    );
  }

  seenIds.add(id);

  if (asText(p.pipeline) !== "default") {
    throw new Error(
      "Unexpected pipeline for deal " +
      id +
      ". Check the search filter."
    );
  }

  const rawAmount = asText(p.amount);

  const isNumber =
    rawAmount !== null &&
    /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(rawAmount) &&
    Number.isFinite(Number(rawAmount));

  return {
    json: {
      deal_id: id,
      deal_name: asText(p.dealname),
      pipeline_id: asText(p.pipeline),
      stage_id: asText(p.dealstage),
      owner_id: asText(p.hubspot_owner_id),

      amount: isNumber ? Number(rawAmount) : null,
      amount_raw: rawAmount,
      amount_parse_status: rawAmount === null
        ? "missing"
        : isNumber
          ? "parsed"
          : "invalid",

      close_date: asText(p.closedate),

      last_contacted_at:
        asText(p.notes_last_contacted),

      last_contacted_property_returned:
        Object.hasOwn(p, "notes_last_contacted"),

      handoff_owner_email:
        asText(p.onboarding_owner_email),

      handoff_kickoff_date:
        asText(p.onboarding_kickoff_date),

      handoff_summary:
        asText(p.onboarding_handoff_summary),

      handoff_status:
        asText(p.onboarding_handoff_status),

      handoff_properties_returned:
        Object.fromEntries([
          "onboarding_owner_email",
          "onboarding_kickoff_date",
          "onboarding_handoff_summary",
          "onboarding_handoff_status"
        ].map(name => [
          name,
          Object.hasOwn(p, name)
        ])),

      created_at:
        asText(p.createdate ?? deal.createdAt),

      source_updated_at:
        asText(
          p.hs_lastmodifieddate ?? deal.updatedAt
        ),

      processed_at_utc: processedAt,
      source_deal_count: response.total,
      read_meta: readMeta
    },

    pairedItem: { item: 0 }
  };
});