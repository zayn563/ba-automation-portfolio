# LinkedIn post — Week 1

Ready-to-use copy after the repository is published. Attach the live screen recording. The URL below is the intended destination, not evidence that publication has happened.

---

Two reports. Same total. Three invoice discrepancies.

For Week 1 of my BA automation portfolio, I built a Sales–Finance reconciliation workflow in n8n.

In the demo, both reports total PKR 600. But invoice-level checks reveal an amount mismatch and two invoices missing from opposite sources.

The workflow supports the follow-up too:

• Review each finding with its source-file and row evidence.
• Assign an owner and record the next action.
• Recheck corrected reports against saved cases.
• Preserve the original finding and correction history.
• Download an Excel reconciliation and case-history CSVs.

One useful lesson: finding an exception is only part of the process. Users also need to know what they just saved and what to do next. I improved the interface so the journey stays in one browser tab with a visible last action and next step.

Built with n8n, JavaScript and Excel. This version uses business rules and synthetic XLSX data; PDF/OCR is future scope.

Workflow, sample data, tests and setup:
https://github.com/zayn563/ba-automation-portfolio

Where does reconciliation create the most friction in your team, and what would you automate first?

#BusinessAnalysis #n8n #WorkflowAutomation #Reconciliation

---

## Alternative closing questions — choose one, not all

- How does your team track a discrepancy from discovery through correction and recheck?
- What evidence would you need before trusting a reconciliation workflow in your daily work?
- Which source-data issue causes the most rework in your reconciliation process?

A relevant question invites useful discussion; no claim is made that it guarantees reach. Reply with your actual implementation decisions and limitations. Use the video for the main post and the four screenshots in the GitHub project gallery; an optional later screenshot post should add a different lesson.
