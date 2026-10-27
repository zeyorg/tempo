# SDK 57 npm advisory triage

**Scope:** `mobile/package.json` and `mobile/package-lock.json` on the SDK 57 / React Native 0.86.3 lockfile. Snapshot date: 2026-10-27 (Asia/Manila).

## Result

Applied compatible transitive updates without changing direct dependency versions or the SDK line. Both iOS and Android Expo exports pass. The final audits still report **8 high-severity package entries** (0 critical, 0 moderate, 0 low) in both all-dependency and `--omit=dev` scans. Those eight entries are inherited from **two distinct underlying advisories**, not eight independent issues.

| Audit snapshot | All dependencies | Production (`--omit=dev`) |
|---|---:|---:|
| Before changes | 16 total: 14 high, 2 moderate | 15 total: 13 high, 2 moderate |
| After clean install | 8 total: 8 high | 8 total: 8 high |

`npm audit` exits 1 because findings remain; the JSON output was written and parsed successfully. Baseline and final counts are separate dated snapshots.

## Compatible fixes applied

Direct app dependency versions are unchanged. The lockfile resolves these affected dependencies to patched versions:

- `@xmldom/xmldom`: 0.8.13 → 0.8.15 and nested 0.9.10 → 0.9.12; both exceed the affected ceilings (0.8.14 / 0.9.11).
- `baseline-browser-mapping`: 2.10.41 → 2.11.33.
- `brace-expansion`: 5.0.9 → 5.0.12.
- `browserslist`: 4.28.4 → 4.29.5 (with its browser-data transitive updates).
- `http-cache-semantics`: 4.2.0 → 4.3.0.
- `postcss-selector-parser`: 6.1.4 → 6.1.5, the first version outside the advisory's `<6.1.5` range.
- `source-map-js`: 1.2.1 → 1.2.2, outside the affected `<1.2.2` range.
- Metro: added a scoped exact override for `@react-native/community-cli-plugin` → `metro@0.84.6`. That plugin's declared Metro range is `^0.84.3`, so 0.84.6 is compatible. The upstream 0.84.6 change replaces `image-size` with Metro's in-tree bounded image-dimension parser; `image-size` and its `queue` dependency are now absent. Expo's separate `@expo/metro` path remains at 0.84.5. `npm ls` confirmed both paths and the removal.

The pre-existing `postcss` and `uuid` overrides are unchanged, and `shell-quote` remains exactly `1.12.0`.

## Remaining advisories and action

### 1. node-forge — GHSA-86w9-cpqp-85rv / CVE-2026-85393 (High)

- **Affected:** `node-forge <=1.4.0`; the reviewed GitHub advisory lists no first patched version. Registry metadata shows 1.4.0 is currently the latest release, and that is the locked version.
- **Issue:** RSA PKCS#1 v1.5 signature verification accepts extra nested `DigestAlgorithm` elements.
- **Path:** `@expo/cli@57.0.32` → `node-forge@1.4.0`; also `@expo/code-signing-certificates@0.0.6` → `node-forge@1.4.0` (the certificate package is used by `expo-updates@57.0.26` and the CLI).
- **Reachability:** The NodeForge use is in Expo's code-signing/tooling path, not an app-source import. The CLI validates a configured certificate (`codesigning.js:258–270, 306–311`; verifier at `@expo/code-signing-certificates/build/main.js:176`). `app.json` has only `updates.url` (`app.json:108–110`), with no `codeSigningCertificate` or `codeSigningMetadata`. This evidence does not prove every Expo Go/development signing path unreachable on device, so device/runtime reachability remains **unverified**.
- **Action:** No safe patched version or compatible override exists yet. Keep the SDK 57 graph; revisit when NodeForge publishes a fix or Expo ships a compatible dependency update. Do not pin 1.4.1 speculatively.

### 2. zod — GHSA-mrhx-c7xc-m3w5 / CVE-2023-54404 (High)

- **Affected:** `<4.6.6`; first patched version is 4.6.6. Registry metadata reports 4.6.7 as current latest, while the lockfile has `zod@3.25.76`.
- **Issue:** Oversized constrained-array validation can exhaust memory.
- **Path:** `@expo/cli@57.0.32` → `zod@3.25.76`. Expo CLI declares `zod: ^3.25.76`; moving to the patched v4 line would violate that requirement and is not a safe SDK 57 override.
- **Reachability:** Zod is inherited from Expo CLI (build/developer tooling), not imported by app source. No app-bundle use was found; device runtime exposure is not indicated by this path.
- **Action:** Wait for an Expo CLI release compatible with patched Zod, or assess it during a separately approved SDK migration. Do not force Zod 4 into the current CLI.

The audit also marks `@expo/cli`, `@expo/code-signing-certificates`, `expo`, `expo-updates`, `@react-native-community/datetimepicker`, and `posthog-react-native` as vulnerable package entries because their dependency/peer paths inherit those two causes. The last two are direct app dependencies, but their audit entries are effects through Expo / Expo Updates, not separate advisories in those packages. `npm audit`'s proposed `fixAvailable` choices include major SDK downgrades (for example Expo 44); they were rejected.

## Verification

- Clean install: offline `npm ci --offline --no-audit --no-fund` could not use the uncached `postcss-selector-parser@6.1.5` tarball; online `npm ci --no-audit --no-fund` succeeded, added 767 packages, and applied the existing `react-native-svg@15.15.4` patch.
- `npm run test`: **1449 passed, 0 failed**.
- `npm run lint` and `npm run typecheck:tests`: passed.
- `EXPO_NO_DOTENV=1 npx expo install --check`: “Dependencies are up to date”.
- `EXPO_NO_DOTENV=1 npx expo export --platform ios`: passed; Metro bundled 4,286 modules and 34 assets.
- `EXPO_NO_DOTENV=1 npx expo export --platform android`: passed; Metro bundled 4,312 modules and 35 assets.
- Final `npm audit --json` and `npm audit --omit=dev --json`: each 8 high, 0 critical/moderate/low; both exit 1 due to the two unresolved causes.
- `expo-doctor` was not run because it is not installed; no extra tool was installed.

Context7's monthly quota was exhausted. Current official Expo docs and the reviewed GitHub advisories/upstream Metro patch were used instead.

## Sources

- [NodeForge advisory GHSA-86w9-cpqp-85rv](https://github.com/advisories/GHSA-86w9-cpqp-85rv)
- [Zod advisory GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)
- [Metro 0.84.4 → 0.84.6 upstream patch](https://github.com/react/metro/compare/v0.84.4...v0.84.6.patch)
- [Expo SDK 57 docs](https://docs.expo.dev/versions/v57.0.0/sdk/expo/)
- [Expo CLI version validation](https://docs.expo.dev/more/expo-cli/)
- [npm `overrides` documentation](https://docs.npmjs.com/cli/v10/configuring-npm/package-json#overrides)
