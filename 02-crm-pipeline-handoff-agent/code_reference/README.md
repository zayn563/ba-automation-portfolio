# Extracted n8n JavaScript

The 17 .js files in this directory are the exact code strings in the packaged workflow, including the read_crm_evidence Code Tool. The workflow/source equality test detects drift between these files and the JSON import.

These are n8n Code-node/Code-Tool bodies, not standalone Node.js programs: they reference n8n helpers and can contain a top-level return for the node's function body. Import the workflow to run them in n8n. The tests supply explicit mocks when running them offline.

All normal Code nodes use the default Run Once for All Items mode. Read_CRM_Evidence_Tool.js is the LangChain Code Tool body; it receives the query string and returns one string instead of an array of n8n items.

See reference/node-inventory.json for the exact node-to-file mapping. Node names are significant because the code references ancestors by name. To update source later, export the working workflow, review it and re-extract both the code and prompt files together.
