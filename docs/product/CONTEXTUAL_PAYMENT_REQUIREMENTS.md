# Contextual Payment Requirements (Phase 03)
Generated: 2026-12-13 17:58:25

- No compulsory deposit banner after registration.
- Contextual insufficient-balance prompts triggered only when an eligible driver initiates a paid action:
  - Application: *"You need ₦150 to apply for this job. Please fund your wallet to continue."*
  - Direct Contract: *"You need ₦1,000 to accept this contract. Please fund your wallet before continuing."*
  - Daily Ride Access: *"You need ₦300 to activate daily ride access. Please fund your wallet to continue."*
- Dynamic amounts served from `config/commercial.php` via API; preserves action context across funding.
