# Canonical Domain Ownership Blueprint (Phase 02B)
Generated: 2026-12-13 17:43:15

## 15 Logical Modular Domains (Single Laravel Monolith)
1. **Identity & Access:** `AuthController`, `User`, `Role`, Sanctum, `CheckRole`, Filament `canAccessPanel()`.
2. **Partner Management:** `DriverController`, `Driver`, `Vehicle`, `DriverAvailability`.
3. **Verification & Trust:** `DriverDocument`, `Guarantor`, `GuarantorVerificationService`, `DocumentOCRService`, `VerificationController`.
4. **Professional Hire:** `JobController`, `TransportJob`, `JobApplication`.
5. **Ride & Dispatch:** `BookingController`, `DriverLocationService`, `Booking`.
6. **Booking & Contracts:** `BookingController`, `ContractController`, `HandoverChecklist`.
7. **Financial Services:** `WalletController`, `Wallet`, `Transaction`, `Payment`, `App\Support\Money`.
8. **Subscriptions & Entitlements:** `SubscriptionController`, `SubscriptionService`, `Subscription`, `SubscriptionPlan`.
9. **Loyalty & Referrals:** `LoyaltyService`, `LoyaltyPoint`, `LoyaltyTransaction`, `HirePointTransaction`.
10. **Safety & Emergency:** `EmergencySosController`, `EmergencyAlert`.
11. **Corporate Services:** `CorporateController`, `CorporateAccount`.
12. **Partner Integrations:** `WebhookController`, Stayport / Paystack adapters.
13. **Notifications & Communication:** `SystemAlertNotification`, Reverb broadcast events.
14. **Intelligence & Training:** `OgaCopilotService` (explicitly marked `experimental: true` where simulated).
15. **Administration & Reporting:** Filament resources/widgets, React Admin API routes (protected by `role:admin,super-admin`).
