# Commercial Compliance & Driver Protection Review (Phase 01B)

> **Disclaimer:** This section flags Nigerian legal, accounting, and regulatory considerations for **qualified Nigerian legal counsel and chartered accountant review**. It does not constitute legal advice or a compliance certification.

| Domain | Regulatory Consideration | Risk & Recommended Action |
| :--- | :--- | :--- |
| **Employment & Recruitment Fees** | Nigerian Labour Act / Federal Ministry of Labour guidelines on charging job seekers recruitment fees. | Obtain Nigerian legal review on structuring ₦150 (open application) and ₦1,000 (direct contract acceptance) as transparent platform/processing/verification-access fees rather than prohibited recruitment placement fees. Clearly disclose *"Application does not guarantee employment."* |
| **Wallet Custody & CBN / PSSP Rules** | Central Bank of Nigeria (CBN) Payment Service Provider / Wallet regulations. | Partner wallet deposits (₦5,000 min) are **customer liabilities / stored value**, not immediate platform revenue. Confirm whether Paystack DVA + closed-loop platform credit requires a licensed PSSP/MMO partnership or escrow custody structure. |
| **Revenue Recognition & Tax (FIRS / VAT)** | IFRS 15 / Nigerian VAT & WHT rules. | Recognize revenue only upon earned fee events (₦150, ₦1,000, ₦300, ₦6,000). Maintain immutable audit logs separating deposits, earned fees, driver earnings, and refunds. |
| **Consumer Protection (FCCPC)** | Federal Competition and Consumer Protection Act (FCCPA). | Provide transparent upfront fee disclosure, zero hidden charges, no auto-renewals without consent, and a documented **refund/withdrawal policy** for drivers who deposit ₦5,000 but cannot complete verification. |
| **Data Protection (NDPA 2023)** | Nigeria Data Protection Act 2023 (NDPC). | Sensitive PII (FRSC licence, NIN, biometrics, guarantor IDs, SOS audio) requires explicit consent, encryption at rest, retention schedules, and removal of hardcoded PII/keys found in Phase 01. |
| **Identity & Road Safety (FRSC / NIMC / LASDRI)** | Mandatory live verification vs sandbox fallbacks. | Disable simulated/sandbox NIN (`NINVerificationService.php:L80-100`) and simulated bank resolution (`PaystackTransferService.php:L40-47`) in production environments. |
