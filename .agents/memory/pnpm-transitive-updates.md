---
name: PNPM transitive dependency updates
description: Avoid unrelated workspace dependency upgrades while patching a transitive vulnerability.
---

Do not assume a PNPM update targeting one dependency only changes that dependency. A patched direct version can coexist with a vulnerable optional-peer version in the lockfile; verify the complete dependency tree and remove stale peer snapshots as well.

**Why:** In this workspace, changing Vite's catalog entry updated app builds but left Vitest's optional Vite peer at the vulnerable version. A recursive update and a global override also refreshed unrelated packages.

**How to apply:** Verify the installed tree and every lockfile reference, including optional peers. Prefer the smallest compatible lockfile refresh; inspect `pnpm dedupe --check` before running it, because deduping may also update unrelated transitive packages. Keep the final lockfile change scoped to the vulnerability.
