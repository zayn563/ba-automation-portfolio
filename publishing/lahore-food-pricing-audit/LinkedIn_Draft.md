# LinkedIn post: Project 03

Rs 860 bought separately. Rs 620 as a combo.

That's a Krunch Burger, fries and a drink at KFC Pakistan. The combo costs 28% less.

I collected 410 menu prices from 5 fast-food brands in Lahore to answer a simple question: what does the same kind of meal cost at each one?

The problem: menus aren't built to be compared. 1 in 5 prices was only a "starting from" price, and most combos didn't say what was inside.

What I built:
• Python scripts that collect prices from public menus
• A PostgreSQL database where each capture is reviewed before it's used
• A Power BI report comparing one similar basket and 19 combos

What I found, for a chicken burger, fries and a drink bought separately:
• KFC: Rs 1,150
• Daily Deli: Rs 1,230
• Dominos: Rs 1,280
• Cheezious (from Rs 845) and OPTP (from Rs 1,260) list starting prices, so I show those as minimums

Sizes and recipes differ, and I could confirm the contents of only 5 of the 19 combos. The report says so on the page.

Prices are from 26 December 2026. Code, tests and limits:
https://github.com/zayn563/ba-automation-portfolio/tree/main/03-lahore-food-pricing-audit

If you lead a BI or pricing team: how do you show incomplete data on a dashboard without losing people's trust in it?

#PowerBI #SQL #DataAnalytics #BusinessAnalysis
