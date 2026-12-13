# Build & release workflow

Internal notes on how versions, releases and installers are produced.

> **Releases stopped after 2.25.0 (#240).** `release-please.yml`, `release-please-config.json` and `.release-please-manifest.json` were removed, so there are no more version bumps, changelog entries or GitHub Releases. `ci.yml` and the manual `build-installers.yml` remain: installers can still be built on demand (see below). The release-please parts of this page are kept for reference, should releases ever restart (restore the files from git history).

## Overview

- **Versioning:** [release-please](https://github.com/googleapis/release-please) reads Conventional Commits on `main` and opens a *release PR*. Merging it bumps `package.json` + `CHANGELOG.md`, tags (bare `MAJOR.MINOR.PATCH`, no `v`) and creates a GitHub Release. See `CONTRIBUTING.md`.
- **Installers:** built by a **manual** GitHub Actions workflow (see below) for macOS, Windows and Linux, and attached to the workflow run as downloadable artifacts.
- **Signing:** installers are currently **unsigned** (see "Unsigned installs"). Code signing / notarization is a later issue (Need `$ 100` for every platform, can't afford right now).
- **Auto-update:** not yet implemented (a later issue; will use `electron-updater`).

## Local build

Produces installers for the **current OS** into `release/` (gitignored):

```bash
npm run build:app          # electron-vite build && electron-builder
```

Target installer should be build on given machine. Like macOS `.dmg` (arm64 + x64) builds on a Mac. Same for Windows/Linux. All targets are best produced by the CI workflow (We can't build a macOS `.dmg` off a Mac, and cross-building is fragile).

Icons live in `build/` (`icon.icns`, `icon.ico`, `icon.png`), generated from `ZNLogo.png`. Packaging config is `electron-builder.yml`.

## Manual installer workflow (build on demand)

Installers are built **on demand**, not on every push, and are attached to the workflow run rather than a GitHub Release, so no tag, version bump or release is needed:

1. Actions → **build-installers** → *Run workflow*. Leave **ref** as `main`, or enter a branch, tag or commit.
2. Each OS runner (macOS, Windows, Linux) builds its installer with `--publish never`.
3. When the run finishes, open it and download the **Artifacts** at the bottom: `installers-macOS`, `installers-Windows`, `installers-Linux`. Each is a zip holding the `.dmg`, `.exe` or `.AppImage`.

Notes:
- You must be signed in to GitHub to download artifacts. They are kept for 30 days (`retention-days` in the workflow).
- The installer file name uses the `version` in `package.json` at that ref. Without release-please, that version no longer changes on its own, so two builds can share a name; bump it by hand if you need to tell them apart.
- Do **not** set `ELECTRON_SKIP_BINARY_DOWNLOAD` here — packaging needs the real Electron runtime (the CI *test* workflow skips it because it only typechecks/tests/builds).
- The `publish:` block in `electron-builder.yml` is unused by this workflow; it only applies to a build run with `--publish always`.

Defined in [`.github/workflows/build-installers.yml`](../.github/workflows/build-installers.yml).

## Unsigned installs (what users see)

Until signing is set up:

- **macOS:** right-click the app → **Open** → confirm (Gatekeeper blocks a double-click on unsigned apps).
- **Windows:** SmartScreen → **More info** → **Run anyway**.
- **Linux (AppImage):** `chmod +x` the file, then run it.

## Branch protection

`main` is protected: a pull request is required to merge, direct pushes are blocked (including for admins), and self-merge is allowed (0 required approvals). CI (`test`) runs on PRs but is **not** a required gate — requiring it would deadlock release-please's bot PRs, whose CI doesn't auto-run.

### Emergency escape hatch

If tooling ever wedges you and you must push to `main` directly, lift protection, push, then re-apply:

```bash
# 1. Temporarily remove protection
gh api -X DELETE repos/kapilsharma/StoryLine/branches/main/protection

# 2. …do the direct push…

# 3. Re-apply protection
gh api -X PUT repos/kapilsharma/StoryLine/branches/main/protection --input - <<'JSON'
{
  "required_status_checks": null,
  "enforce_admins": true,
  "required_pull_request_reviews": { "required_approving_review_count": 0 },
  "restrictions": null
}
JSON
```
