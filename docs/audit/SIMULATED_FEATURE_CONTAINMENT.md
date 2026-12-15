# Simulated Intelligence Containment
- `OgaCopilotService::getDemandRadar()` now explicitly returns `status: 'experimental'`, `is_simulated: true`, `mode: 'experimental_static'`.
- `GuarantorVerificationService::analyzeGuarantorCall()` no longer auto-verifies guarantors via `rand()` scores; sets `verified: false`, `status: 'manual_review_required'`, `is_simulated: true`.
- Verified by PHPUnit (`test_simulated_copilot_demand_radar_is_explicitly_marked_experimental`).
