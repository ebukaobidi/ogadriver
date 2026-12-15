# Repository Recovery & Cleanup Plan

## 1. Recovery Procedure
- Snapshot location: `C:\xampp\htdocs\ogadriver-audit-export\phase02a-recovery-snapshot.zip`
- Restore any individual modified file by extracting it over `C:\xampp\htdocs\ogadriver.ng\<relative-path>`.
- No destructive Git commands (`git reset --hard`, `git clean -fd`) were executed.

## 2. Recommended Cleanup (Owner Approval Required — Not Executed)
1. Remove accumulated untracked build bundles in `public/assets/` (1,055+ files) and `backend/public/assets/`.
2. Move/archive root ZIPs (`ogadriver_app.zip`, `frontend_dist.zip`, `pwa_update.zip`, `ogadriver_deploy.zip`, `ogadriver.ng.zip`) and `ogadriver_restore.sql` outside the Git repo.
3. Archive `python Scripts/` (~116 historical patch scripts) and `backend/frontend/fix_*.py` / `refactor*.cjs`.
4. Consolidate or retire legacy `frontend/` directory and update `deploy.sh` to target `backend/frontend/`.
