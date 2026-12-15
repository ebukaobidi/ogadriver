# Dependency & Configuration Review

- **Composer (`composer.json`):** `laravel/ai` and `google/cloud-vision` are referenced in PHP code but not declared in `composer.json`. `phpunit/phpunit` is in `require-dev` but not installed in `vendor/` (`--no-dev`).
- **Root `package.json`:** Contains stray `"react-native-maps": "^1.29.11"` dependency.
- **Reverb vs Echo Port Mismatch:** `config/reverb.php` defaults to port `8080`; `backend/frontend/src/api/echo.js` and `websocket.js` default to `6001`.
- **Deploy Script Path Mismatch:** `deploy.sh` runs `cd frontend` instead of `cd backend/frontend`.
