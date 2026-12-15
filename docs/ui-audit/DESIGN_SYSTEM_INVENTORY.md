# Design System Inventory (Phase 01B)

Extracted directly from `mobile/src/context/ThemeContext.js`, `mobile/tailwind.config.js`, `mobile/src/navigation/DriverNavigator.js`, `HirerNavigator.js`, and `backend/frontend/tailwind.config.js`.

---

## 1. Existing Brand & Theme Tokens (Preserve)

| Token | Dark Mode | Light Mode | Source |
| :--- | :--- | :--- | :--- |
| **Screen Background** | `#090d16` | `#ffffff` (`#f8fafc` nav) | `ThemeContext.js:L70,94` |
| **Card Surface** | `#121927` | `#f8fafc` / `#ffffff` | `ThemeContext.js:L71,95` |
| **Border** | `#1e293b` | `#e2e8f0` / `#cbd5e1` | `ThemeContext.js:L72,96` |
| **Primary Text** | `#ffffff` | `#0f172a` | `ThemeContext.js:L73,97` |
| **Secondary Text** | `#94a3b8` | `#64748b` | `ThemeContext.js:L74,98` |
| **Brand Green (Primary)** | `#00e588` / `#10b981` | `#059669` / `#008751` | `DriverNavigator.js:L106`, `ThemeContext.js:L75-77` |
| **Caution / Surge Amber** | `#ffc107` / `#f59e0b` | `#f59e0b` / `#d97706` | `ThemeContext.js:L79-83` |
| **Web Brand Mint** | `#1cd188` (`#15a86c` dark) | `#0a5c25` (Naija Green) | `backend/frontend/tailwind.config.js:L11-21` |

---

## 2. Component & Styling Inconsistencies Identified
1. **Inline `themeStyles` Duplication:** Almost every screen (`DriverWalletScreen`, `DriverSubscriptionScreen`, `DriverStatusScreen`, `DriverApplicationReviewScreen`) re-declares its own `themeStyles` object instead of consuming `themeColors` from `useTheme()`.
2. **Mixed Styling Paradigms:** Screens mix NativeWind `className="..."`, inline `style={{ ... }}`, and `StyleSheet.create(...)` on the same elements.
3. **Inconsistent Primary Green:** `#00e588` (Partner dark), `#10b981` (Hirer dark), `#059669` (light), and `#008751` (Nigerian green) are used interchangeably. Standardize semantic tokens (`accentPrimary`, `accentPressed`, `accentSurface`) inside `ThemeContext.js`.
4. **Contextual Payment Bottom Sheet Spec:** Use `rounded-t-3xl`, `cardBg` (`#121927` / `#ffffff`), `borderColor`, `16px` horizontal padding, `48px` primary CTA (`#059669` / `#00e588`), and `expo-haptics` light impact on confirmation—matching existing modal sheets.
