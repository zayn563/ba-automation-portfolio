# Prompt files

| File | Meaning |
|---|---|
| AI_Agent_System_Message.txt | Complete effective system instructions, with the base prepared message and additional interpretation rules combined for reading |
| AI_Agent_System_Message.expression.txt | Exact expression stored in the Agent's System Message field |
| AI_Agent_User_Message.expression.txt | Exact Agent user-message expression; its values come from Prepare AI Investigation |
| Read_CRM_Evidence_Description.txt | Exact Code Tool description supplied to the model |

The imported workflow is already wired to these instructions. In n8n use the dynamic expression as configured rather than concatenating the full readable message with the base prompt a second time. The offline pipeline test compares the readable message with the evaluated actual expression.

Prepare AI Investigation contains the base system message and the selected deal/question. It must use the actual local record ID. The validator remains authoritative for the evidence/rule contract; prompts alone do not establish correctness.
