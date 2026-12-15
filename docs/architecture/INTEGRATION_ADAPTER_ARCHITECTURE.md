# Integration Adapter Architecture (Phase 02B)
Generated: 2026-12-13 17:43:15

## Fail-Closed External Adapters
- NIN verification, bank resolution, Paystack webhooks, and Guarantor verification fail closed when provider keys are unconfigured — never returning unconditional verified status.
- `OgaCopilotService` simulated demand radar is explicitly tagged `experimental: true`.
