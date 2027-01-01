# LinkedIn post: Project 04

6,533 late orders. One route had 908 of them.

I analysed 96,446 real orders from Olist, a marketplace in Brazil, to answer one question: if a manager can pay for only one fix, which one prevents the most late deliveries?

The problem: when a parcel is late, the seller blames the courier and the courier blames the seller.

What I built:
• SQL rules that give every late order one main cause
• A Power BI report that compares three fixes
• An n8n workflow that reminds sellers on WhatsApp the day before a deadline, and sends the manager a short call list every Monday

What I found:
• 70% of late orders lost their time at the courier stage
• Sellers dispatching on time would prevent 812 late orders. Shortening the slowest courier trips would prevent 2,544
• São Paulo to Rio de Janeiro is the worst route, and distance doesn't explain it. A 20-day limit on that route alone would have prevented 595

These are estimates from past orders. The data has no costs, and the reminders are a demo on my own phone.

Report, code, requirements and test results, including the test that failed:
https://github.com/zayn563/ba-automation-portfolio/tree/main/04-late-delivery-analysis

If you manage deliveries: when one route keeps running late, what do you check first?

#PowerBI #SQL #BusinessAnalysis #SupplyChain
