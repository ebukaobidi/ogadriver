# Phase 06.2C Runtime Acceptance Matrix

| Area | Status | Evidence |
|---|---|---|
| Website desktop/mobile | PASS | Playwright screenshots and browser runtime |
| PWA manifest/SW/offline | PASS | HTTP 200 and activated offline reload |
| Isolated API environment | PASS | 127.0.0.1 proxy and explicit API URL |
| Backend suite | PASS | 153 passed, 644 assertions |
| Restricted MariaDB | PASS | FIN-01 through FIN-12 and provider/quote scenarios |
| Android emulator launch | PASS | AVD booted and boot-completed once |
| Android app launch | BLOCKED | Emulator disconnected before package installation |
| Android Partner build | BLOCKED | Maven DNS/SSL timeout |
| Android Hirer build | NOT RUN | Same dependency blocker |
| Partner runtime journeys | BLOCKED | No installed app or device |
| Hirer runtime journeys | BLOCKED | No installed app or device |
| Cross-service Ride/Hire concurrency | BLOCKED | Independent two-worker MariaDB run unavailable |
| FIN-07 | PASS | Restricted harness separate account/plan/quote/key evidence |
| Live Paystack payout | NOT RUN | Mock/synthetic only |
