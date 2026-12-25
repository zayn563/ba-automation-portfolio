# Import and run Project 02

## 1. Preserve the original

Import `workflows/CRM_Pipeline_Handoff_Agent.json` as a **new** workflow named “CRM Pipeline & Handoff Investigation — Portfolio.” Keep the original CRM Agent workflow and its state/history tables unchanged. Do not replace the working workflow or clear its baseline.

Use the workflow menu's Import JSON / Import from File option, according to the installed version. The exported source was reported from n8n 3.5.6. Custom node types are not required; this export uses built-in Code, Data Table, HTTP Request, file conversion and bundled LangChain/Groq nodes. Compatibility with other n8n versions has not been certified.

The shared workflow is inactive, unpinned and not available through MCP by default. All node names and connections are retained because the JavaScript references node names. Do not rename nodes without updating those references.

## 2. Reconnect HubSpot Header Auth

Open **Read HubSpot Deals**. The actual export uses the following configuration, rather than OAuth:

| Field | Value |
|---|---|
| Method | POST |
| URL | https://api.hubapi.com/crm/objects/2026-09/deals/search |
| Authentication | Generic Credential Type |
| Generic Auth Type | Header Auth |
| Send Body | On |
| Specify Body | Using JSON |
| Body | Already included; also available in reference/hubspot-search-request.json |
| Response Format | JSON |
| Include Response Headers and Status | On |

Select an existing compatible Header Auth credential or create one in n8n. Its header Name is `Authorization`; its Value is `Bearer YOUR_HUBSPOT_TOKEN`, replacing the placeholder locally with a valid token permitted to read the demo deals. Keep that value in the credential manager, not the workflow body or public source. This setup guide does not create a new HubSpot app or grant permissions.

The source code expects an envelope containing `statusCode`, `headers` and `body`. It validates HTTP Date against the local request window, so the computer clock must be correct. Keep source nodes unpinned.

## 3. Reconnect Groq

Open **Groq Chat Model** and select your saved Groq credential. The imported settings are:

| Setting | Value |
|---|---|
| Model | openai/gpt-oss-20b |
| Maximum Number of Tokens | 2000 |
| Sampling Temperature | 0 |

The Agent remains connected to this model and the Code Tool. Return Intermediate Steps is enabled. Its unused Require Specific Output Format option is disabled in the shared copy because no Output Parser is connected; the existing Validate AI Investigation Code node still checks the response.

The complete effective system message is in `prompts/AI_Agent_System_Message.txt`. The exact dynamic n8n expression is stored separately; use the expression in the Agent because it combines the prepared system prompt with the additional interpretation instructions.

Do not attach CRM-write, messaging or unrelated tools to this read-only demonstration. Groq free-plan limits apply; a 429 response needs an appropriate retry after the provider's rate limit resets, not invented fallback evidence.

## 4. Create two fresh Data Tables

In the same n8n project, create these tables and user-defined columns. Every column below is **String**. Leave the tables empty; keep n8n's own IDs and created/updated timestamps.

| Table name | Columns |
|---|---|
| CRM_Tracking_State_Portfolio | tracker_id, payload_json |
| CRM_Resolution_History_Portfolio | run_id, report_json, resolution_markdown |

The table names include Portfolio to avoid accidentally reusing the original baseline. The tracker ID inside the code remains `CRM_WEEK1_V1`; a separate table isolates this test history.

The publication copy deliberately clears table IDs. Select the new table in **each** of these nodes:

| Node | Select table |
|---|---|
| Load CRM Tracking State | CRM_Tracking_State_Portfolio |
| Save CRM Tracking State | CRM_Tracking_State_Portfolio |
| Save CRM Resolution History | CRM_Resolution_History_Portfolio |

Retain the imported filters and mappings. If n8n clears mappings when a table is selected, restore:

- Load: Row / Get; filter tracker_id equals `CRM_WEEK1_V1`; Return All on; **Settings > Always Output Data on**.
- History: Row / Upsert; match run_id to `{{ $json.run_id }}`; map run_id, report_json and resolution_markdown from the incoming item.
- State: Row / Upsert; match tracker_id to `{{ $('Compare CRM Snapshots').first().json.tracker_id }}`; map tracker_id and payload_json from Compare CRM Snapshots using the corresponding first-item expressions.

No seeded empty JSON row is necessary. An empty read emits one empty item so Compare CRM Snapshots can establish the baseline. History is saved before state; run one execution at a time and inspect partial write failures before retrying.

## 5. Confirm properties, scope and date

The request includes these actual internal handoff property names:

| Internal name | Deal property type |
|---|---|
| onboarding_owner_email | Single-line text |
| onboarding_kickoff_date | Date picker |
| onboarding_handoff_summary | Multi-line text |
| onboarding_handoff_status | Dropdown with Pending / Ready / Accepted internal values compatible with the normalization logic |

The source maps pipeline `default` and stages `qualifiedtobuy`, `closedwon`, `closedlost`. Labels alone do not establish internal IDs. Required properties are explicitly requested; omitted properties are not treated as known blanks.

Check Owner and Close Date sets `AS_OF_DATE = "2026-12-21"` and `REPORTING_TIME_ZONE = "Asia/Karachi"`. Preserve these for the author's existing fixtures. The code is evaluating current records against a fixed policy date, not querying an as-of CRM history.

For another account, deal IDs and stages may differ. Newly created records can be later than the fixed evaluation date and correctly require review. Use deliberately compatible synthetic fixtures or a separately configured live-date demonstration with a new tracking context. Do not change policy/date and reuse an incompatible saved baseline.

Current intake expects 1–200 returned deals in one complete page. A next-page cursor, count mismatch or empty result stops the flow. Pagination is not implemented.

## 6. Select the investigation deal

Open **Prepare AI Investigation**. The exported value is:

```javascript
const DEAL_ID = "383330427578";
```

That is the author's DEMO-16 record ID. Keep it only when using that same account and record. Otherwise replace the string with the actual ID of your selected synthetic `DEMO-xx` record, not its name. The current code intentionally rejects non-DEMO deal names.

The Diagnose CRM Pipeline node checks the named DEMO-06/11/14/15/16/17 fixtures. It is fixture-specific diagnostic assistance, not a universal list of required deals. Missing/mismatched fixture diagnoses in another account need interpretation; changing a rule to force those fixtures to PASS is not appropriate.

## 7. Execute manually and accept

Run the **whole workflow** using Execute workflow. Do not add a schedule or webhook for this acceptance step. A manual-trigger portfolio demonstration does not require n8n Publish and is not a public hosted application.

With the same current source records and fixed policy used in Run 170, expect:

- Two open findings: missing owner on DEMO-02 and overdue close date on DEMO-03.
- All four Closed Won handoffs pass.
- The first run in the fresh tables creates a new baseline with two findings and **zero historical clearances**. It will not replay the original baseline 148.
- Selected DEMO-16 has no current findings and no invented corrective action.
- Downloaded HTML and XLSX share the current execution ID and action queue.
- An unchanged repeat does not count historical clearances again.

To demonstrate clearance in the fresh tables, first record an actual failing synthetic condition, then correct it in HubSpot and fetch again. Do not manufacture a change solely inside a report.

Record the run IDs and outcome in ACCEPTANCE.md. Native import, actual credentials, Data Table remapping and live model behavior have not been executed by the package builder.
