# Pilot plan: Hello Health!

The goal is to learn, with real older people, whether this helps. The measures and the bar for success are set **before** the first call so the result cannot be bent afterwards.

## Who
- 10 older people (60+), each with a family member and, where possible, a doctor who agrees to use the doctor view.
- One town, four weeks. Hindi or English.
- Each person (or their guardian) gives consent first. Read the consent text below and tick **Consent** in Care plan, which is what switches real calls on.

## Consent text (read aloud, in Hindi or English)
> "Hello Health will call you at your medicine times to remind you and ask how you are. What you say is turned into text, and a computer reads it to understand your answer. Your family and your doctor can see your answers, your medicines and how you have been. It does not give medical advice and it is not a replacement for your doctor. You can stop at any time, ask for a copy of everything, or have it all deleted."

## What we measure (weekly)
| Measure | How | Bar for success |
|---|---|---|
| Calls answered | `node scripts/pilot-report.js` | 70% or more of first calls |
| Doses taken (self-reported on the call) | same report | Shown against each person's own starting week; no target imposed |
| Alerts that mattered | Family confirms each urgent alert: useful, false alarm, missed | False alarms under 1 in 5; **zero missed emergencies** |
| Family confidence | 1 to 5 stars in the app (Care plan, bottom) plus one open question | Average 4 or more |
| Doctor usefulness | Doctor stars on the dashboard, plus "did the dashboard change a decision?" | At least 1 documented change per doctor |
| Dropouts and why | Plain notes | Reported as they are |

## Safety rules during the pilot
- A real person checks every urgent alert the same day.
- Anyone who says they feel unsafe is called back by a human.
- Stop the pilot for a person at their or their family's first request, and erase their data on request.

## Report
At the end of week four, run the report, write the numbers next to the bar above, and say plainly which bars were met and which were not.
