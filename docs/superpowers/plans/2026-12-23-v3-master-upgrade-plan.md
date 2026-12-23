# ICTC Studio Pro v3.0.0 — Master Research & Implementation Plan

> **Spec & Detailed Plan (Vietnamese):** Saved alongside this plan in the conversation artifact `v3_master_upgrade_plan.md`.
> **Goal:** Upgrade ICTC Studio Pro from v2.0.0 to v3.0.0 with Dehancer/Capture One/Evoto-grade GPU color science, 200+ curated trademark-safe presets + HaldCLUT `.png` loader, local AI portrait & 3D relight tools, and smart gallery auto-sync.

## Global Constraints
- 100% local offline photo processing (0 credit, no login, no photo uploads).
- Strict IP & trademark compliance: zero commercial brand names in presets or UI.
- Windows PowerShell 5.1 build commands (`npm.cmd`, `npx.cmd`) and `tests/history.test.ts` i18n parity (`vi.ts`, `en.ts`, `es.ts`).
- WebGL2 16-bit half-float pipeline neutrality: all new adjustment keys default to `0` and must leave pixels untouched at `0`.

## Review Focus
1. `colorDensity`, `filmPrint`, `skinUniformity` at `0` must be bit-identical / neutral in WebGL2 tests.
2. Adaptive AI Look must not clip blown highlights or crush dark shadows on extreme-exposure RAW/JPEG photos.
3. HaldCLUT `.png` decoder must validate square dimensions (level 8 = 512×512, level 12 = 1728×1728, level 16 = 4096×4096) and reject invalid images gracefully without crashing GPU memory.
4. `vi.ts`, `en.ts`, and `es.ts` must have identical adjustment keys and distinct translations (passing `tests/history.test.ts`).
5. Private GitHub Release `v3.0.0` packaging must include `ICTC-Studio-Pro-3.0.0-win-x64-Setup.exe` and `SHA256SUMS.txt`.

## Milestones
- [ ] **Phase 1 (v2.1):** GPU Color Science (`colorDensity`, `filmPrint`, `skinUniformity`) + Adaptive AI Color Look toggle + WebGL2 tests.
- [ ] **Phase 2 (v2.2):** Expand Preset Library from 116 to 200+ (VIP Editorial, Vintage 35mm/120mm, Travel, Landscape, New Airy Japan/Korea, Newborn) + HaldCLUT `.png` decoder + My Presets manager.
- [ ] **Phase 3 (v2.3):** Local AI Glasses Glare Remover, Subtle Face Contour (468-pt), Stray Hair Cleanup Brush, and 3D Relight / Atmosphere AI dialog.
- [ ] **Phase 4 (v3.0):** Smart Gallery Auto-Sync (per-photo Exposure/WB matching), Speed Edit shortcuts, full test suite, Windows Packaging, Git push & GitHub Release `v3.0.0`.
