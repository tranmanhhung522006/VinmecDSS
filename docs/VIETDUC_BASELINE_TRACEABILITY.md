# Viet Duc DSS — prototype traceability

Planning baseline: VietDuc_DSS_MS_Project_Task_List(1).xlsx and VietDuc_DSS_Project_Workbook_Compact(1).xlsx. 70 workdays, 34 work packages, 14 roles, estimated project cost VND 500,610,000. These are hypothetical implementation estimates, not actual prototype expenditure.

| WBS | Implemented code / evidence | Remaining verification |
|---|---|---|
| 4.4.1–4.4.4 | priority.time.engine.ts v2: minute-based whole-visit estimates, qualified pool, per-window rooms, reserve rotation, deterministic ranking by unmet demand and active staff-time cost | independent case verification and UI smoke test |
| 4.5.1–4.5.4 | three four-hour windows, at most two windows per synthetic doctor, separate reserve rotation, demand +30%, urgent +50%, active staff absence; remaining-window reallocation | confirm availability and duty assumptions in simulated UAT |
| 4.7.1–4.7.4 | priority planning workspace, historical aggregate forecast or manual demand, emergency boundary, expandable settings, Viet Duc green theme | browser/mobile accessibility and simulated user task testing |
| 4.8.1–4.8.4 | immutable server-calculated priority study snapshots, manager review, one-time decision, approval blocked for unresolved urgent demand or reserve deficit | role isolation, API and database integration/UAT |
| 4.9.1–4.9.4 | authenticated priority explanation with computed facts only, structured qualitative OpenAI response or deterministic fallback; no database writes to plans | live API quota, outage and adversarial testing |
| 4.10.1–4.10.4 | CI and Render configuration | separate Neon database, deployed smoke tests, backup/restore and demo evidence |

Risks R01–R06, R11, R12–R15, R18–R20, R23–R26 remain subject to the original register. Do not replace estimated residual ratings with achieved ratings without evidence. An unresolved priority shortage is a review exception, not a clinical decision. Forecasts are synthetic hospital aggregate examples, not validated specialty forecasts. No actual patient records, emergency triage, hospital integration or production-ready roster is supported. Use a separate Neon database and verify demo access controls before hosting.

Quick demo: Dashboard → Daily Planning → Shift Allocation → Manual or historical forecast → confirm simulated urgent totals → Calculate → Compare options / surge → simulate a staff-confirmed resource change in Shift Allocation → Explain (staff session) → Save → Manager review. No LLM alters the numeric result.


Version 2 remains an academic simulation: consultation times (15/25 min default), 8-hour maximum duty, nested synthetic availability (highest IDs unavailable), 4-hour windows, and staff-time cost are editable assumptions, not confirmed hospital policy. Reserve staff are not automatically released. A change applies only to the affected remaining window; other planned windows are preserved, not claimed as actual staffing. Daily planning is an aggregate estimate; the shift model checks per-window feasibility. Whole-visit packing is conservative, not a patient-level schedule. Original plan and reallocation evidence are kept in the same saved snapshot. The separate on-premise implementation MPP, if adopted, requires its own traceability review.
