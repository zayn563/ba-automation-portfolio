# Draft — publish after repository review and recorded demonstration

I built a CRM pipeline and handoff investigation workflow using HubSpot, n8n, JavaScript and Groq.

The business question: which deals need attention, and how can we tell whether a previous finding was actually corrected?

The workflow applies five explicit checks for ownership, close dates, commercial amount, recorded contact and Closed Won handoff completeness. It saves before/after evidence, distinguishes newly cleared findings from those that remain clear, and reopens a finding when the underlying fields regress.

AI supports investigation for one selected deal through a read-only evidence tool. Deterministic rules own the finding list, and proposed actions still need human review.

In the synthetic demonstration, the final reports identify two remaining findings across 18 deals. The project includes an importable workflow, extracted code, test evidence and readable HTML/Excel reports. It makes no CRM updates or sends notifications.

Project: https://github.com/zayn563/ba-automation-portfolio/tree/main/02-crm-pipeline-handoff-agent

What evidence would you want before accepting a CRM handoff as complete?

#BusinessAnalysis #n8n #WorkflowAutomation #SalesOperations

Before posting: confirm that the project URL opens, review the actual CI result, record native import status accurately and attach the real demonstration video. This draft has not been posted.
