# Credential Rotation Checklist (Project Owner Action Required)

> Do NOT rotate external production credentials automatically without coordinating deployment windows.

1. **VPS Root SSH Password** (previously exposed in `deploy_frontend_vps.py` / `deploy_frontend_zip.py`) — Rotate immediately & switch to SSH key auth.
2. **Stayport Partner Shared Secret** (`STAYPORT_PARTNER_SECRET`) — Rotate jointly with Stayport.ng.
3. **LocationIQ API Key** (`LOCATIONIQ_API_KEY`) — Rotate & restrict by HTTP referrer / server IP.
4. **Google Maps API Key** (`GOOGLE_MAPS_API_KEY`) — Rotate & restrict to Android package + SHA-1 fingerprint (`com.ogadriver.partner`, `com.ogadriver.hirer`).
5. **Paystack Keys** (`PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`) — Verify secret key was never committed; audit public key usage in EAS secrets.
6. **Super Admin / Test Account Passwords** (`superadmin@ogadriver.ng`, accounts in `reset_accounts.php`).
