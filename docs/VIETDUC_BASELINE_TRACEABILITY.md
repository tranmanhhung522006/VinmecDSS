# Viet Duc DSS — final MPP baseline and prototype traceability

Authoritative academic project schedule: `VietDuc_OutpatientDSS_ProjectPlan (1).mpp`. Baseline 10 May–27 August 2027; 80 working days; 7 phases; 37 work packages; 134 detailed tasks; 10 milestones; 13 labor roles; 223 person-days. Total planned cost VND 880,000,000 (460m labor, 340m nonlabor, 80m contingency). These are hypothetical implementation estimates, not prototype expenditure.

| MPP scope | Academic prototype evidence | Proposed hospital implementation / remaining verification |
|---|---|---|
| 4.1 — data and HIS ETL | Synthetic aggregate visit history and editable sample data | Read-only HIS interface, aggregate ETL, vendor validation; not connected |
| 4.3 — forecasting | Historical weekday mean, trailing mean, forecast comparison and quality evidence | Validate model performance including exponential smoothing and walk-forward on authorized aggregate data |
| 4.4 — priority daily planning | priority.time.engine.ts v2: minute-based visits, urgent-first ranking, qualified staff, rooms and protected reserve | Hospital-validated service times, staffing limits and post-duty availability |
| 4.5 — shift and surge | Three 4-hour windows, maximum 8 hours per synthetic doctor, reserves, stress tests, remaining-window reallocation | Validate real roster, escalation protocol and reserve policy |
| 4.7 — UI | Simple forecast → daily → shift workflow; editable fictional examples; advanced settings | Accessibility and simulated usability verification |
| 4.8 — decisions | Server-recomputed immutable studies, review and history; approval guards for urgent shortages or reserve deficits | Role isolation, audit and database UAT |
| 4.9 — advisory | Optional OpenAI explanation of computed aggregate facts; deterministic fallback; no numerical plan changes | Proposed on-premises quantized LLM/GPU and local audit tools; not provisioned |
| 4.10 — BYOD | Prototype account controls only | Proposed SSO/MFA, managed MDM/MAM, VPN and remote wipe; not implemented or certified |
| 4.11 — integration and deployment | Render/Neon configuration and CI | Proposed on-premises React/Nest/PostgreSQL deployment; integration, recovery and security verification |
| Phase 5 — tests, remediation and UAT | Automated prototype tests | Hospital acceptance testing and remediation |
| Phase 6 — training and pilot | Academic demo | Proposed staff training and parallel pilot; no real pilot conducted |

Prototype scope: outpatient resource planning only. OR and inpatient commitments are external: staff enter remaining qualified availability after those duties, then subtract only additional absences. Staff-confirmed urgent outpatient visits are not emergency triage. Emergency cases follow the hospital emergency pathway outside this DSS. No PHI, HIS connection, real roster, clinical decision or real hospital deployment is supported.

Demo: Dashboard → Demand Forecasting → Daily Planning → Shift Allocation → Simulate emergency staff diversion (outpatient resource impact only) → Explain (staff session) → Save → Decision Review → Decision History. Advanced models remain in Methods & Models.

All visit duration, availability, reserve, cost and stress assumptions are editable synthetic values. Daily planning estimates aggregate capacity; shift planning validates window feasibility. AI never changes the deterministic output. The project budget is distinct from simulated staffing cost.

The MPP is kept unchanged, including the pilot wording Mon–Fri versus its recorded 12–18 August 2027 dates. The updated workbook and slide deck document this discrepancy; confirm actual hospital working calendar before any real implementation.
