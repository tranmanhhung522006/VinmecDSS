# Viet Duc DSS — prototype traceability

Planning baseline: VietDuc_DSS_MS_Project_Task_List(1).xlsx and VietDuc_DSS_Project_Workbook_Compact(1).xlsx. 70 workdays, 34 work packages, 14 roles, estimated project cost VND 500,610,000. These are hypothetical implementation estimates, not actual prototype expenditure.

| WBS | Implemented code / evidence | Remaining verification |
|---|---|---|
| 4.4.1–4.4.4 | priority.engine.ts: weighted urgent workload, qualified pool, rooms, protected reserve, deterministic ranking, best allocation per feasible count | independent case verification and UI smoke test |
| 4.5.1–4.5.4 | three windows, disjoint synthetic doctor assignment, demand +30%, urgent +50%, one qualified absence; fixed allocation vs reoptimized stress | confirm assumed availability and conservative one-window-per-doctor constraint |
| 4.7.1–4.7.4 | priority planning workspace, historical aggregate forecast or manual demand, emergency boundary, expandable settings, Viet Duc green theme | browser/mobile accessibility and simulated user task testing |
| 4.8.1–4.8.4 | immutable server-calculated priority study snapshots, manager review, one-time decision, approval blocked when urgent demand remains unmet | role isolation, API and database integration/UAT |
| 4.9.1–4.9.4 | authenticated priority explanation with computed facts only, structured qualitative OpenAI response or deterministic fallback; no database writes to plans | live API quota, outage and adversarial testing |
| 4.10.1–4.10.4 | CI and Render configuration | separate Neon database, deployed smoke tests, backup/restore and demo evidence |

Risks R01–R06, R11, R12–R15, R18–R20, R23–R26 remain subject to the original register. Do not replace estimated residual ratings with achieved ratings without evidence. An unresolved priority shortage is a review exception, not a clinical decision. Forecasts are synthetic hospital aggregate examples, not validated specialty forecasts. No actual patient records, emergency triage, hospital integration or production-ready roster is supported. Use a separate Neon database and verify demo access controls before hosting.

Quick demo: Dashboard → Start resource planning → Manual or historical forecast → confirm simulated urgent totals → Calculate → Compare options / surge → Explain (staff session) → Save → Manager review. No LLM alters the numeric result.
