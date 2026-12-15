# Hirer Experience Audit — Ride, Hire & Account (Phase 01B)

**Preserved Navigation:** `Ride` | `Hire` | `Account` (`mobile/src/navigation/HirerNavigator.js`)

---

## 1. Strategic Separation Assessment
The Hirer app correctly separates **transportation** (`Ride` -> `RideBookingScreen.js`) from **professional driver hiring** (`Hire` -> `HireBookingScreen.js`, `PostJobScreen.js`, `SearchDriversScreen.js`) and **account management** (`Account` -> `ProfileScreen.js`). This 3-tab structure is clean, intuitive, and **must be preserved without adding tabs**.

---

## 2. Tab-by-Tab Findings

### 2.1 `Ride` Tab (`RideBookingScreen.js` — 2,229 lines)
- **Already Implemented (Do Not Duplicate):**
  - Dual map support (`react-native-maps` native + `OpenStreetMap` Leaflet WebView fallback).
  - Intermediate stops (`stops` array — *"Stop & Continue"*).
  - Saved places integration (`SecureStore` `saved_places`) & `MapLocationPickerModal`.
  - Active booking polling, driver assignment display, and completion rating prompt.
  - Android hardware `BackHandler` modal dismissal.
- **Usability & Intelligence Gaps:**
  1. **Monolithic Screen Size:** 2,229 lines in one component causes unnecessary re-renders on every keystroke or poll tick.
  2. **Hardcoded LocationIQ Autocomplete Key:** Embedded client-side in `RideBookingScreen.js:L329` instead of proxying through `/api/location/*`.
  3. **No Landmark Note Field:** Nigerian pickups heavily rely on landmarks (*"Opposite GTBank, beside total filling station"*); add a progressive-disclosure optional landmark instruction field inside the pickup sheet.
  4. **Booking Draft Persistence:** Closing the app mid-booking loses pickup/dropoff/stops state; persist active draft to `AsyncStorage`/`SecureStore`.
  5. **Polling vs WebSocket:** Active ride status polls via `setInterval`; add exponential backoff on network errors and offline banner indicator.

### 2.2 `Hire` Tab (`HireBookingScreen.js` — 1,965 lines; `SearchDriversScreen.js`; `PostJobScreen.js`)
- **Already Implemented (Do Not Duplicate):**
  - Clear `Driver only` vs `Driver + car` mode toggle (`hireType`).
  - Engagement durations: `Hourly`, `Daily`, `Weekly`, `Monthly / Full-Time`.
  - Vehicle tiers (`Economy`, `Comfort`, `Executive VIP`) and schedule presets (`Now`, `Tomorrow`, `Next Monday`, `Custom` with `DateTimePicker`).
  - Saved places and map picker.
- **Usability & Intelligence Gaps:**
  1. **Trust & Verification Badges:** Driver cards should surface *genuine* backend verification states (`FRSC Verified`, `Guarantor Verified`, `Identity Verified`) — never display "Verified" for preliminary-admitted drivers.
  2. **Pricing Transparency:** Clearly show employer-side fees vs driver remuneration and escrow protection terms before confirming.
  3. **Small-Screen Density:** On 360px-wide Android devices, multi-chip rows (`Hourly/Daily/Weekly/Monthly` + schedule chips) can wrap awkwardly; use horizontal `ScrollView` chips with consistent `minHeight: 44`.

### 2.3 `Account` Tab (`ProfileScreen.js` — 1,784 lines)
- **Already Implemented:** Wallet, Payment Cards, Saved Places, KYC Verification, Loyalty, Referrals, Report Infraction, Emergency SOS, App Settings, Terms & Privacy, Conversations/Chat.
- **Gaps:**
  1. Hardcoded fallback personal email/phone in `ProfileScreen.js` (must be removed/replaced with empty state).
  2. Active bookings shortcut should be prominently pinned at the top of `Account` when a hirer has an active contract or scheduled ride.
