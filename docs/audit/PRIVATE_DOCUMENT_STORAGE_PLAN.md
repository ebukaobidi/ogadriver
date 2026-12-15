# Private Identity Document Storage Foundation & Migration Plan
- Implemented authorized endpoint `GET /api/drivers/{driver}/documents/{documentId}/file` (`DriverController::downloadDocument`) checking `local` (private) disk first, then `public` disk fallback for legacy files, strictly denying unauthorized users (`403`).
- Verified by PHPUnit (`test_private_document_access_denies_other_users_and_allows_owner_and_admin`).
- **Release Blocker:** Existing production identity documents stored on `public` disk remain publicly accessible until relocated during an approved Phase 02B maintenance window.
