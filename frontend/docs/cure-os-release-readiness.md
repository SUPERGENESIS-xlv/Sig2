# Cure-OS release readiness

## Current state

This repository already has a MIT license, a GNOME Shell status widget, a
systemd-backed PinkPop/cure-oracle service, and a Debian package build script.
The GNOME widget now presents MENTE, QPU-use, and campaign progress as clear
meters, with the simulated IBM source labelled explicitly.
The `/fairy-console` route is a separate, local-only navigation/AI co-driver
visual prototype; it does not enable GPT, TCP, vehicle I/O, or OS GPU telemetry.
See [`fairy-driver-navigation-console.md`](./fairy-driver-navigation-console.md)
before treating it as a product capability.

Publishing is **not enabled** by this checklist:

- The root npm project is `chart-ui` and is marked private. Its `chartui` CLI
  generates meshes; it is not the reusable rendering SDK.
- The backend has no public Python project metadata. The `cure-os` system
  package and `cure-api` SDK need separate package boundaries.
- Debian currently builds `pinkpop-cure-oracle`, and its `Maintainer` is a
  placeholder. Do not rename or publish it until the responsible owner and
  upgrade/migration path are confirmed.
- A GitHub Actions workflow validates these artifacts with read-only
  permissions; it does not publish packages.

The npm and PyPI registry endpoints for the proposed names `chartui`,
`cure-api`, and `cure-os` returned 404 when checked on 2026-12-14. This is a
point-in-time observation, not a reservation or guarantee of availability.
Check again under the release owner immediately before publishing.

## Distribution boundaries

| Distribution | Target registry / format | Contents |
|---|---|---|
| `chartui` | Public npm package | Reusable TypeScript/React Three Fiber rendering APIs, declarations, required shaders/assets, and a small documented public API. Exclude the private Next.js application and backend. React, Three.js, and Fiber should have deliberate peer-dependency ranges. |
| `cure-api` | PyPI wheel and sdist | A documented Python SDK and versioned API models/client. Keep OS installation, web application extras, IBM access, and development tools out of the minimal dependency set. |
| `cure-os` | Signed OS packages/repository; initially `.deb` if Pop!_OS/Ubuntu is the supported target | The supported desktop/service integration, GNOME extension, and install/uninstall lifecycle. It may depend on the `cure-api` runtime, but should not duplicate the SDK as an unrelated PyPI package. |

Keep the current web application and `chartui` library as separate artifacts.
The `npm install chartui` consumer should not install MT5, NextAuth, backend
services, or unrelated application data just to render a water scene.

## Ownership and authentication gates

Before any public release:

1. Name one accountable maintainer for each npm, PyPI, GitHub, and OS-package
   publishing identity. Use organization/team ownership where available, with
   at least two recovery-capable maintainers.
2. Verify rights to all code, dependencies, fonts, screenshots, logos,
   simulation samples, and artwork. Preserve the existing MIT notice and
   copyright attribution; add third-party notices when required.
3. Enable mandatory two-factor authentication on maintainer and registry
   accounts. Store recovery codes offline; never commit them.
4. Prefer npm provenance and PyPI Trusted Publishing (OIDC) from protected
   GitHub release workflows over long-lived publish tokens. Do not add tokens
   or signing keys to CI until package ownership and release approval are
   confirmed.
5. Sign OS repository metadata and packages. Keep signing keys outside the
   repository and separate from the service's runtime API tokens.

These are account-owner actions and cannot be completed by repository
metadata alone.

## Version and compatibility policy

- Version `chartui`, `cure-api`, and `cure-os` independently using SemVer.
- Use `0.y.z` while APIs and package boundaries are experimental. A breaking
  change increments the minor version during `0.x`; patches remain
  backward-compatible. Declare `1.0.0` only after the public API and support
  window are stable.
- Pin and version replay schemas, receipt claims, and service API separately.
  A package release must state which schema/API versions it supports.
- Map a `cure-os` SemVer release to the OS package version and packaging
  revision explicitly; do not use the internal `cure-S1-r57` campaign label as
  the only public package version.
- Keep release notes and migration instructions for renamed packages,
  configuration paths, service names, and GNOME extension UUIDs.

## CI and release workflow

The checked-in validation workflow runs type checks, targeted Cure-OS service
and GNOME-widget tests, and builds the OS and extension artifacts. It has read
permissions only and does not publish.

Release flow:

1. Open a reviewed PR; require the validation workflow and artifact inspection
   to pass.
2. Confirm license/notice review, registry ownership, available names, 2FA,
   version, and release notes.
3. Create a protected, signed version tag. CI builds immutable artifacts from
   that tag and records checksums.
4. Inspect the npm tarball, Python wheel/sdist, GNOME extension ZIP, and OS
   package before approval. Publish only the distributions that have passed
   their own release gates.
5. Verify the published artifacts from a clean environment and document
   installation, upgrade, rollback, and removal.

Do not grant automatic publishing to ordinary pull-request or branch builds.

## Artifact inspection checklist

- **npm:** use `npm pack --dry-run` and inspect the resulting tarball. Allowlist
  `dist`, public types, assets, README, and license. Reject `.env` files,
  private keys, local datasets, credentials, `node_modules`, `.next`, and the
  full application.
- **PyPI:** build both wheel and sdist; run `twine check`; inspect the archive
  file lists and metadata. Verify Python requirements, entry points, license,
  and supported Python versions.
- **GNOME extension:** build the ZIP and verify it contains only the extension
  metadata, JavaScript modules, and stylesheet. Test on supported GNOME
  versions; this branch currently targets GNOME 42–44.
- **OS package:** inspect `dpkg-deb --contents` and control metadata. Test
  install, upgrade, service failure, removal, and purge in a disposable VM.
  Ensure generated tokens and local state are created at install time and are
  not embedded in the package.
- **All artifacts:** scan for secrets and unintended user data, produce
  checksums, and preserve the original license and required third-party
  notices.

## Human-owned decisions still required

- Which organization/person owns the npm and PyPI names and can enable 2FA?
- Is the initial `cure-os` target Pop!_OS 22.04 / GNOME 42 specifically, or
  should GNOME 45+ and another desktop be in the first support matrix?
- Is the product name “Cure-OS” replacing “PinkPop OS”, or should PinkPop remain
  the desktop distribution and Cure-OS name the packaged service layer?
- Which maintainer contact replaces the placeholder in Debian control
  metadata?

Until these are answered by the release owner, keep current package identifiers
and service migrations unchanged.
