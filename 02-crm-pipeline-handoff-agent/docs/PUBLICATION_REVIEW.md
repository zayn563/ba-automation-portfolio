# Publication review

The supplied source export contains 29 nodes, is inactive and has no pinned data. The working account's workflow has not been changed.

## Changes in the shared copy

- Removed workflow ID/version ID, instance metadata and account tags.
- Removed two saved credential bindings. Authentication modes remain intact for reconnection.
- Cleared three Data Table selectors, including cached names/account URLs. Select two fresh tables after import.
- Disabled availableInMCP in the shared copy.
- Changed the Agent's unused hasOutputParser flag from true to false. No output parser was attached; the existing Code validator remains connected.
- Gave the import a distinct portfolio name.
- Trimmed trailing spaces in the copied HTML sample without changing visible content; the XLSX sample is unchanged.

All 29 node names, node IDs, positions, 17 code strings and connections are preserved. The JavaScript files in code_reference are exact extracted strings, not earlier development variants. Synthetic record IDs are retained for traceability and must be configured for another account.

The initial token-pattern scan found no Groq/GitHub token-shaped strings in the export. Credential bindings and account/table metadata were removed before publication. This is a scoped source review, not a comprehensive independent security audit.

## Runtime boundaries

The only HTTP Request node performs HubSpot deal search. No CRM mutation or messaging node is included. Data Tables persist local tracking state/history. The sole Agent tool reads prepared evidence; MCP availability and production activation are off in the public import.

The HTTP source guard and evidence receipt are consistency/provenance checks, not proof against every stale source, malicious edit or model interpretation. Model output still needs human review. The current main reports depend on successful AI validation; if that branch fails, do not assume new business-report files were generated. Detailed deterministic brief/resolution outputs can be available separately, depending on the executed path.

## Not yet established

Native import of this publication copy, permissions in another HubSpot account, live Groq behavior after import and first GitHub Actions execution remain pending. No deployment, messages, GitHub push or LinkedIn post is performed by preparing the package.
