# Partner Experience Audit — Home, Jobs, Earnings & Profile (Phase 01B)

**Preserved Navigation:** `Home` | `Jobs` | `Earnings` | `Profile` (`mobile/src/navigation/DriverNavigator.js`)

---

## 1. Tab-by-Tab Findings

### 1.1 `Home` Tab (`NaijaDriverHomeScreen.js` — 3,224 lines)
- **Already Implemented (Do Not Duplicate):**
  - Live map (`react-native-maps` + `OpenStreetMap` fallback), dark/light map styles, online/offline availability toggle, Oga Radio walkie-talkie PTT channels, incoming ride/request handling, SOS access.
- **Critical UX & Architecture Findings:**
  1. **Not Status-Adaptive for Preliminary Drivers:** Newly registered or verification-incomplete drivers need a calm, opportunity-first progressive banner showing qualification progress and next step—without flashing a ₦5,000 wallet deposit demand.
  2. **Monolithic Complexity (3,224 lines):** Map, radio audio recording/playback, ride offers, and modals all live in one component, risking frame drops on low-end Android devices.
  3. **Distraction Prevention While Driving:** When a trip is `in_progress`, non-essential widgets (radio channel browser, promotional cards, wallet banners) should collapse to a minimal high-contrast navigation + SOS strip.
  4. **Category-Aware Priority:**
     - *Category A (Professional Hire only):* Emphasize open job matches, direct contract offers, and qualification status—not ride-subscription prompts.
     - *Category B (Ride Partner):* Emphasize online toggle, active ride pass status, and nearby ride radar.
     - *Category C (Dual-Service):* Show unified status pill (`Ride Pass: Active/Inactive` + `Open Hire Offers`) without duplicating tabs.

### 1.2 `Jobs` Tab (`DriverJobsScreen.js` — 838 lines; `ProposalsScreen.js`; `ScheduleScreen.js`)
- **Findings:**
  - Needs clear segmented filter pills within the existing `Jobs` screen: **Open Jobs**, **Direct Offers**, **My Applications**, **Active Contracts**, **Saved**.
  - Job cards should show title, location, compensation, duration, vehicle arrangement, and eligibility badge cleanly—keeping the ₦150 application fee transparent without dominating the card.
  - Restricted jobs should remain discoverable with a *"Complete Verification to Apply"* CTA that deep-links to the exact missing document.

### 1.3 `Earnings` Tab (`EarningsScreen.js` — 779 lines; `DriverWalletScreen.js` — 1,134 lines; `InstantCashoutScreen.js`)
- **Already Implemented:** Paystack DVA virtual account, Paystack WebView top-up with `PRESET_TOPUP_AMOUNTS = [5000, 10000, 20000, 50000]`, bank resolution, cashout modal, transaction history.
- **Gaps:**
  - Clearly separate **Withdrawable Earnings** from **Wallet Credit / Deposits** and **Escrow Held** so drivers never confuse deposited credit with trip earnings.
  - Show itemized fee deductions (₦150 application, ₦1,000 contract acceptance, ₦300 daily pass) with transaction references.

### 1.4 `Profile` Tab (`DriverProfileScreen.js` — 2,229 lines; `DriverDocumentsScreen.js`; `DriverSubscriptionScreen.js`)
- **Findings:**
  - Consolidate qualification checklist (Licence, Identity, Guarantor, Vehicle Docs) with per-document status (`Pending`, `Verified`, `Rejected — Tap to Resubmit`, `Expiring Soon`).
  - Remove hardcoded personal/ops phone numbers in `DriverProfileScreen.js`.
  - Keep `DriverSubscriptionScreen.js` focused on **Ride Access** (₦300 Daily / ₦1,750 Weekly / ₦6,000 Monthly) rather than pushing subscriptions onto Professional Hire-only partners.
