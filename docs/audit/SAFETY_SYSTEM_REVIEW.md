# Safety System Review & Stabilization

- **Fixed Conflicting Reverse SOS Route:** Removed duplicate `POST /api/drivers/sos/reverse` pointing to `EmergencySosController@triggerSos`; retained `SosController@triggerReverseSos`.
- **Fixed SOS Delivery Truthfulness:** `EmergencySosController::triggerSos()` now tracks actual `TermiiNotificationAdapter::sendSms()` results and returns explicit `delivery_status` (`recorded` | `delivery_attempted` | `delivered`) + `delivered_count`.
- **Fixed Covert Duress Alert:** `EmergencySosController::covertAlert()` now validates 4-digit PIN format (`digits:4`) and verifies against stored `duress_pin` when configured.
- **Removed Hardcoded Operations Phone:** `EmergencySosController.php` now reads `SOS_COMMAND_CENTER_PHONE` from config/env.
