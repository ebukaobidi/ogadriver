# Ride Subscription Review & Lifecycle Architecture (Phase 01B)

## 1. Existing Implementation Audited
- **Seeder:** `database/seeders/SubscriptionPlanSeeder.php`
- **Controller:** `app/Http/Controllers/Api/SubscriptionController.php`
- **Mobile Screen:** `mobile/src/screens/driver/DriverSubscriptionScreen.js` (593 lines)

### Existing Approved `with_car` Plans (Preserve Pricing)
| Plan Name | Period | Price | Daily Equivalent | Savings |
| :--- | :--- | ---: | ---: | :--- |
| `1-Day Shift Pass` | Daily (1 day) | **₦300** | ₦300/day | Baseline |
| `7-Day Fleet Operative Pass` | Weekly (7 days) | **₦1,750** | ₦250/day | Save 17% |
| `30-Day Executive Fleet Pass` | Monthly (30 days) | **₦6,000** | ₦200/day | **Save 33%** (vs 30 × ₦300 = ₦9,000) |
| `90-Day Fleet Master Pass` | Quarterly (90 days) | **₦13,500** | ₦150/day | Save 50% |

### Legacy `without_car` Plans Flagged for Review
`SubscriptionPlanSeeder.php:L138-205` seeds `without_car` subscription passes (₦300/day, ₦1,500/wk, ₦5,000/mo, ₦12,000/qtr). Under the Phase 01B commercial model, **Professional Hire-only partners must not be required to buy a subscription**—they pay ₦150 per open job application and ₦1,000 per direct contract acceptance. Recommend hiding/deprecating `without_car` subscriptions for Category A partners upon owner approval.

---

## 2. Subscription Lifecycle & Safety Rules
1. **Validity Window:** `PaymentService::planDurationDays()` returns `1` day for daily and `30` days for monthly (`ends_at = now()->addDays($days)` — **rolling 24-hour / 30-day period** using authoritative server UTC time, not client device clock). Preserve this rolling validity policy and document it clearly in UI copy.
2. **Duplicate Prevention:** Block purchasing a new daily pass while an active daily or monthly pass has remaining time (or explicitly offer an upgrade path that credits/extends cleanly).
3. **Active-Ride Non-Interruption:** If `ends_at` passes while a ride is `in_progress`, **do not interrupt the active ride** or cut off navigation/SOS/tracking. Block acceptance of *subsequent* rides once the active trip completes.
4. **No Auto-Renewal Without Consent:** Never auto-deduct wallet balance on expiry; send expiry reminders (e.g., 2 hours before daily expiry, 3 days & 1 day before monthly expiry via `SubscriptionDunningService`).
5. **Contextual Activation:** Trigger the subscription bottom sheet only when a qualified Ride/Dual partner toggles online for rides or taps Accept on an ordinary ride without an active pass.
