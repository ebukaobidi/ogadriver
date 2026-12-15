# Existing Mobile UI Inventory — OgaDriver (Phase 01B)

**Workspace:** `C:\xampp\htdocs\ogadriver.ng`  
**Audit Date:** 2026-12-13  
**Framework:** Expo `~57.0.4` / React Native `0.86.0` / React Navigation `7.x` / NativeWind `2.0.11`

---

## 1. Entry Points & Variant Architecture

| Component | Path | Actual Role |
| :--- | :--- | :--- |
| **Active Entry Point** | `mobile/index.js` -> `mobile/App.js` | `registerRootComponent(App)` mounts `SafeAreaProvider` -> `ErrorBoundary` -> `CountryProvider` -> `LanguageProvider` -> `AppControlReceiver` -> `AppNavigator`. |
| **Dynamic Variant Resolver** | `mobile/app.config.js` + `mobile/src/config/appVariant.js` | Selects `app.driver.json` (`com.ogadriver.partner`, `OgaDriver Partner`) or `app.hirer.json` (`com.ogadriver.hirer`, `OgaDriver Hire & Ride`) using `EXPO_PUBLIC_APP_VARIANT` and Android package name. |
| **Legacy Standalone Entries** | `mobile/AppDriver.js`, `mobile/AppHirer.js` | Standalone variant wrappers **not** wired to `mobile/index.js` or `mobile/package.json` (`"main": "index.js"`). Kept in repo but bypassed by active builds. |
| **Root Navigator** | `mobile/src/navigation/AppNavigator.js` | Checks `SecureStore` `auth_token` against `/auth/me`, enforces variant-to-role match (`driver` vs `hirer`/`employer`), and routes to `HybridNavigator`. |
| **Variant Router** | `mobile/src/navigation/HybridNavigator.js` | Dispatches to `DriverNavigator` (4 tabs: `Home`, `Jobs`, `Earnings`, `Profile`) or `HirerNavigator` (3 tabs: `Ride`, `Hire`, `Account`). |

---

## 2. Installed APKs vs Current Source Version

| APK File (`public/downloads/`) | Size | Last Modified | Source Alignment |
| :--- | ---: | :--- | :--- |
| `ogadriver-driver.apk` / `OgaDriver-Partner.apk` | 88,304,281 B | 2026-11-12 | Identical binary pair. Predates uncommitted working-tree changes (63 modified files in `mobile/`). |
| `OgaDriver-Hirer.apk` / `ogadriver-ride.apk` | 88,304,208 B | 2026-11-12 | Identical binary pair. Predates uncommitted working-tree changes in `mobile/`. |
| `OgaDriver-Partner-aligned.apk` | 84,532,343 B | 2026-10-22 | Older build prior to commit `fb766ec` (2026-10-24). |

**Conclusion:** None of the prebuilt APKs in `public/downloads/` reflect the current uncommitted `mobile/` working tree.

---

## 3. Visual Capture & Emulator Limitation

- **Local Environment Check:** `adb` is not installed on PATH and no Android emulator or physical device is connected to this host.
- **Policy Compliance:** Per Section 5 (*"Do not fabricate screenshots. Where a screen cannot be rendered, document the limitation."*), **0 fabricated screenshots** are included. All 39 screens, 9 shared components, and 4 navigators were audited directly from source code, layout styles, theme tokens, and navigation wiring.

---

## 4. Complete Mobile Screen Inventory (39 Screens)

### 4.1 Partner (Driver) Screens (`mobile/src/screens/driver/` — 17 screens)
| Screen | Lines | Navigation Placement | Theme Support |
| :--- | ---: | :--- | :--- |
| `NaijaDriverHomeScreen.js` | 3,224 | `Home` tab root | Light & Dark (`useTheme`) |
| `DriverProfileScreen.js` | 2,229 | `Profile` tab root | Light & Dark |
| `DriverAssessmentScreen.js` | 1,688 | Shared Driver stack | Light & Dark |
| `DriverStatusScreen.js` | 1,329 | Pre-auth Onboarding Step 2 | **Light only** (`const isDark = false`) |
| `DriverWalletScreen.js` | 1,134 | Shared Driver stack | Light & Dark |
| `DriverDocumentsScreen.js` | 879 | Shared Driver stack | Light & Dark |
| `DriverJobsScreen.js` | 838 | `Jobs` tab root | Light & Dark |
| `EarningsScreen.js` | 779 | `Earnings` tab root | Light & Dark |
| `DriverSubscriptionScreen.js` | 593 | Shared Driver stack | Light & Dark |
| `DriverApplicationReviewScreen.js` | 491 | Pre-auth Onboarding Step 3 | **Light only** (`const isDark = false`) |
| `DriverRegisterScreen.js` | 475 | Pre-auth Onboarding Step 1 | **Light only** (`const isDark = false`) |
| `DriverLoginScreen.js` | — | Pre-auth Login | Light & Dark |
| `BoostProfileScreen.js` | — | Shared Driver stack | Light & Dark |
| `InstantCashoutScreen.js` | — | Shared Driver stack | Light & Dark |
| `ProposalsScreen.js` | — | Shared Driver stack | Light & Dark |
| `ScheduleScreen.js` | — | Shared Driver stack | Light & Dark |
| `VehicleInspectionScreen.js` | — | Shared Driver stack | Light & Dark |

### 4.2 Hirer Screens (`mobile/src/screens/hirer/` — 9 screens)
| Screen | Lines | Navigation Placement | Theme Support |
| :--- | ---: | :--- | :--- |
| `RideBookingScreen.js` | 2,229 | `Ride` tab root | Light & Dark |
| `HireBookingScreen.js` | 1,965 | `Hire` tab root | Light & Dark |
| `HirerBookingsScreen.js` | — | Shared Hirer stack | Light & Dark |
| `SearchDriversScreen.js` | — | Shared Hirer stack | Light & Dark |
| `PostJobScreen.js` | — | Shared Hirer stack | Light & Dark |
| `JobDetailsScreen.js` | — | Shared Driver & Hirer stacks | Light & Dark |
| `TripPreferencesScreen.js` | — | Shared Hirer stack | Light & Dark |
| `HirerLoginScreen.js` | — | Pre-auth Login | Light & Dark |
| `HirerRegisterScreen.js` | — | Pre-auth Register | Light & Dark |

### 4.3 Shared Screens (`mobile/src/screens/shared/` — 13 screens)
`ProfileScreen.js` (1,784 L), `PaymentCardsScreen.js` (992 L), `WalletScreen.js`, `ChatScreen.js`, `ConversationsListScreen.js`, `EmergencySosScreen.js`, `KycVerificationScreen.js`, `LoyaltyScreen.js`, `ReferralScreen.js`, `ReportInfractionScreen.js`, `SavedPlacesScreen.js`, `TermsAndPrivacyScreen.js`, `AppSettingsScreen.js`.

### 4.4 Shared Components (`mobile/src/components/` — 9 components)
`AppControlReceiver.js`, `ErrorBoundary.js`, `ForgotPasswordModal.js`, `HeaderBar.js`, `MapLocationPickerModal.js`, `OnboardingHeader.js`, `OpenStreetMap.js`, `VipNdaModal.js`.
