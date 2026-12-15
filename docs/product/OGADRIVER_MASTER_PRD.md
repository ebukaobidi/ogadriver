# OgaDriver Master Product Requirements Document (PRD)
Generated: 2026-12-13 17:58:25 | Phase: 03

## 1. Executive Vision
OgaDriver.ng is an integrated professional driver employment, passenger transportation, corporate mobility, verification, safety, and operational intelligence ecosystem built for Nigeria.
**Governing Philosophy:** *Simple to use. Professional by design. Intelligent underneath. Trusted throughout.*
**Commercial Principle:** *One account. One wallet. Multiple services. Independent commercial entitlements.*

## 2. Preserved Mobile Navigation Architecture
- **Hirer App (`AppHirer.js`):** `Ride` | `Hire` | `Account` (3 permanent tabs — unchanged).
- **Partner App (`AppDriver.js`):** `Home` | `Jobs` | `Earnings` | `Profile` (4 permanent tabs — unchanged).
- **Driver Onboarding:** 3-stage visual architecture (`1. Registration`, `2. Driver & Vehicle Profile`, `3. Vetting & Documents`) — unchanged.

## 3. Product Divisions (Logical Architecture)
1. **OgaDriver Hire** (`HIRE_SERVICE_REQUIREMENTS.md`) — Professional driver employment & contracts.
2. **OgaDriver Ride** (`RIDE_SERVICE_REQUIREMENTS.md`) — On-demand, scheduled, and recurring passenger transportation.
3. **OgaDriver Business** (`CORPORATE_PRODUCT_REQUIREMENTS.md`) — Corporate mobility, fleet, and workforce services.
4. **OgaDriver Academy** (`ACADEMY_PRODUCT_REQUIREMENTS.md`) — Assessments, training, and career progression.
5. **OgaDriver Trust** (`TRUST_AND_SAFETY_REQUIREMENTS.md`) — Identity, guarantor, document verification, and SOS safety.
6. **OgaDriver Connect** (`EXTERNAL_PARTNER_REQUIREMENTS.md`) — Hotels, airports, Stayport, and partner integrations.

## 4. Authoritative Commercial Reference (Feature-Gated Pending Legal Sign-Off)
| Activity | Rule |
|---|---|
| Registration / Opportunity Discovery / Service Activation | Free |
| Minimum Partner Wallet Top-Up | NGN 5,000 (`500000` kobo) |
| Open Professional Job Application | NGN 150 (`15000` kobo) — *Gate disabled* |
| Direct Professional Contract Acceptance | NGN 1,000 (`100000` kobo) — *Gate disabled* |
| Daily Ride Access | NGN 300 (`30000` kobo) |
| Monthly Ride Access | NGN 6,000 (`600000` kobo — existing seeded plan) |

## 5. Supporting Documents Index
All 34 supporting product specifications reside in `docs/product/` and are cross-referenced in `docs/audit/PRODUCT_REQUIREMENTS_TRACEABILITY_MATRIX.md`.
