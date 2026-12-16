# Phase 06.2C APK Distribution Plan

## Required file strategy
- Keep existing `/download/partner` and `/download/hirer` routes.
- Publish versioned files outside the Git checkout.
- Use immutable filenames such as `OgaDriver-Partner-<version>-<commit>.apk`.
- Publish SHA-256 checksums and release metadata.
- Update existing download routes to remain backward-compatible.

## Rollback
- Preserve at least the latest known-good APK.
- Retain existing public URL aliases.
- Do not delete or replace existing APKs until a verified replacement is available.

## Current blocker
The Partner native build did not complete because Maven Central could not be resolved.
No APK was generated or replaced.
