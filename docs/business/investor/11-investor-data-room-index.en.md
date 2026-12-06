# OXENN — Investor Data Room Index

**Version:** 1.0 | **Status:** Proposed structure; not ready for external sharing.

## 1. Folder structure
| Folder | Contents | Current status |
|---|---|---|
| 00-Read-Me | Index, usage guide, snapshot date, authorized audience | This is the initial index |
| 01-Company | Company profile, registration, ownership, licenses | Legal identity pending |
| 02-Founders-Team | Verified bios, roles, time commitment | Awaiting owner information |
| 03-Product | Product overview, scope, roadmap, demo, capability status | Descriptive documents exist; runtime requires fresh verification |
| 04-Market | Iran research, ICP, discovery, competitors, TAM/SAM/SOM | Initial desk research; field validation remains |
| 05-Traction | Interviews, LOIs, pilots, contracts, payments, cohorts | Keep empty until evidence exists |
| 06-Financials | Model, assumptions, budget, cash flow, use of proceeds | Framework exists; numeric inputs pending |
| 07-Legal-IP | Code/IP ownership, contracts, trademarks, privacy | Legal review required |
| 08-Technology-Security | Architecture, threat model, tests, CI, providers | Tie status to a specific commit/environment |
| 09-Fundraising | Teaser, pitch deck, funding ask, correspondence | Teaser draft; pitch-deck design stage is excluded from current execution by owner instruction |
| 10-Archive | Old/superseded documents | Read-only and clearly labeled |

## 2. Document register
Track document ID/title; version and dates; content owner and approver; confidentiality; status (draft/internal-approved/investor-approved/superseded); source/commit; next review date; and reason for prior-version changes.

## 3. Access classification
Public: explicitly approved content. Verified investor: selected business/financial documents, NDA where needed. Internal confidential: code, sensitive architecture, vulnerability reports, customer data, credentials, personal information. Never share API keys, passwords, tokens, customer data without permission, third-party trade secrets, or unnecessary identity data.

## 4. Pre-sharing controls
Record recipient and purpose; determine NDA/legal need; remove secrets and personal/customer data; review claims register; freeze version snapshot and commit/date; grant least-privilege, time-bounded access; log and revoke access; prevent superseded files from appearing current.

## 5. Current gaps
Legal entity/jurisdiction/cap table; founder/team details; code/IP ownership; approved financial model and raise amount; customer/contract/payment evidence; fresh product/security status; legal and privacy documents all require completion or audit.

## 6. Readiness criterion
The data room is ready only when every required document has an owner and version, claims are consistent, confidential information is controlled, sharing permissions are clear, and access can be revoked. Creating folders does not mean documents are complete.

## 7. Repository boundary
Keep non-sensitive working documents in docs/business/investor. Do not place identity documents, cap tables, contracts, or customer data in the code repository without an explicit security/legal decision.
