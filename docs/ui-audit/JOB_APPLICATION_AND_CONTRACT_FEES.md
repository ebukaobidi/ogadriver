# Open Job Application & Direct Contract Acceptance Fees (Phase 01B)

## 1. Open Job Application Flow (₦150)
- **Browsing:** Free. Display title, location, compensation, duration, working arrangements, vehicle arrangements, required experience, qualifications, `Application fee: ₦150`, availability, and *"Submitting an application does not guarantee employment."*
- **9-Step Server-Side Pre-Check (`POST /api/jobs/{job}/apply`):**
  1. Authenticated driver identity
  2. Active (non-suspended/non-blacklisted) account status
  3. Professional qualification status
  4. Guarantor verification completed
  5. Mandatory documents verified & unexpired
  6. Job-specific eligibility (e.g., vehicle class / certifications)
  7. Job still open & accepting applications
  8. No existing application by this driver for this job (`unique(job_id, driver_id)`)
  9. Available wallet balance `>= ₦150`
- **Atomic Execution:** Deduct ₦150 inside `DB::transaction()` with row lock (`lockForUpdate()`) **only** after explicit confirmation and inside the same transaction that inserts `job_applications`. If insertion fails, roll back deduction. Return transaction reference + application ID.

---

## 2. Direct Professional Contract Acceptance Flow (₦1,000)
- **Receiving, Opening, Reviewing, or Declining:** **Free (₦0)**.
- **10-Step Server-Side Pre-Check (`POST /api/bookings/{booking}/accept` for professional hire contracts):**
  1. Authenticated driver identity
  2. Active account status
  3. Contract addressed to this driver (ownership)
  4. Contract validity (not expired)
  5. Contract availability (still `pending`, not withdrawn)
  6. Professional qualification
  7. Guarantor verification completed
  8. Mandatory documents verified & unexpired
  9. Job/contract-specific requirements met
  10. Available wallet balance `>= ₦1,000`
- **Anti-Double-Charge Rule:** Never automatically charge both the ₦150 open job application fee and the ₦1,000 direct contract acceptance fee for the same engagement unless an explicitly approved commercial rule is configured and disclosed.
- **No Ride Spillover:** Ordinary ride dispatch acceptance (`booking_mode = 'open_ride'` / on-demand ride) must **never** trigger ₦150 or ₦1,000 fees.
