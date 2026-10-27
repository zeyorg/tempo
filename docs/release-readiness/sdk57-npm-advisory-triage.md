# SDK 57 npm advisory triage

**Scope:** `mobile/package.json` and `mobile/package-lock.json` on the SDK 57 / React Native 0.86.3 lockfile. Snapshot date: 2026-10-27 (Asia/Manila). This revision adds the advisory inventory, the node-forge reachability trace, the Metro scope, and provenance to the text reviewed at commit `c7ccad7`.

**Reviewed commit:** `c7ccad7246f70bc5d00bcea9ccbd4f14fadee7be` (`fix(deps): apply safe SDK 57 advisory updates`), parent `a857c8e24955cab85e6c2d09043b8d63ca0ed645`. As of this revision the worktree HEAD is `981e92a`, and `mobile/package.json` and `mobile/package-lock.json` are unchanged from `c7ccad7`.

## Result

Applied compatible transitive updates without changing direct dependency versions or the SDK line. Recorded at `c7ccad7` and not re-run in this revision: both iOS and Android Expo exports pass (bundling only). The final audits still report **8 high-severity package entries** (0 critical, 0 moderate, 0 low) in both all-dependency and `--omit=dev` scans. Those eight entries come from **two distinct advisories**, GHSA-86w9-cpqp-85rv (node-forge) and GHSA-mrhx-c7xc-m3w5 (zod), not eight independent issues.

| Audit snapshot | All dependencies | Production (`--omit=dev`) | Evidence |
|---|---:|---:|---|
| Before changes (lock `a857c8e`) | 16 total: 14 high, 2 moderate | 15 total: 13 high, 2 moderate | `tempo-next-decisions/deps/baseline-audit-all.json` and `baseline-audit-prod.json` (2026-10-27). Re-run on `a857c8e` today gives the same counts and entries. |
| After clean install (lock `c7ccad7`) | 8 total: 8 high | 8 total: 8 high | `tempo-next-decisions/parent-audit-all.json` and `parent-audit-prod.json` (2026-10-27). Re-run on `c7ccad7` today gives the same 8 entries. |

`npm audit` exits 1 because findings remain; the JSON output was written and parsed. Baseline and final counts are separate dated snapshots. Hashes and provenance are under "Provenance" below.

## Inventory

Table A is the current inventory. Table B is the pre-change inventory. Table C lists every advisory behind A and B. Lock lines refer to `mobile/package-lock.json`: current lines at `c7ccad7`, pre-change lines at `a857c8e`.

### Table A — current inventory (8 high entries, `c7ccad7`)

Source: `tempo-next-decisions/parent-audit-all.json` (SHA-256 `b0e5f47c24c97dcf0aadce0a970d8b5c5943278d50eb0560a7a06c0274d0c745`). Only node-forge and zod carry advisories of their own; the other six entries are flagged through those two.

| Advisory (GHSA / CVE) | Audit entry | Affected range: advisory / npm entry | First patched (advisory) | npm `fixAvailable` (not taken) | Lock path, `c7ccad7` (line) | Advisory URL |
|---|---|---|---|---|---|---|
| GHSA-86w9-cpqp-85rv / CVE-2026-85393 | `node-forge` | `<= 1.4.0` / `*` | none listed | expo-updates 0.11.7 (major) | `node_modules/node-forge` (7531) | https://github.com/advisories/GHSA-86w9-cpqp-85rv |
| GHSA-mrhx-c7xc-m3w5 / CVE-2023-54404 | `zod` | `< 4.6.6` / `<4.6.6` | 4.6.6 | expo 44.0.6 (major) | `node_modules/zod` (10253) | https://github.com/advisories/GHSA-mrhx-c7xc-m3w5 |
| none; inherits node-forge | `@expo/code-signing-certificates` | n/a / `*` | n/a | expo-updates 0.11.7 (major) | `node_modules/@expo/code-signing-certificates` (1230) | via GHSA-86w9-cpqp-85rv |
| none; inherits node-forge, zod | `@expo/cli` (nested under `expo`) | n/a / `<=0.0.0-canary-20231123-1b19f96-4 \|\| >=0.0.1-canary-20231125-d600e44` | n/a | expo 44.0.6 (major) | `node_modules/expo/node_modules/@expo/cli` (5318) | via GHSA-86w9-cpqp-85rv, GHSA-mrhx-c7xc-m3w5 |
| none; inherits @expo/code-signing-certificates | `expo-updates` | n/a / `<=0.0.1-canary-20240418-8d74597 \|\| >=0.12.0` | n/a | expo-updates 0.11.7 (major) | `node_modules/expo-updates` (5256) | via GHSA-86w9-cpqp-85rv |
| none; inherits @expo/cli | `expo` | n/a / `>=45.0.0-beta.1` | n/a | expo 44.0.6 (major) | `node_modules/expo` (4839) | via GHSA-86w9-cpqp-85rv, GHSA-mrhx-c7xc-m3w5 |
| none; inherits expo (optional peer) | `@react-native-community/datetimepicker` | n/a / `>=8.2.0` | n/a | @react-native-community/datetimepicker 8.1.1 (major) | `node_modules/@react-native-community/datetimepicker` (2721) | via GHSA-86w9-cpqp-85rv, GHSA-mrhx-c7xc-m3w5 |
| none; inherits expo-updates (optional peer) | `posthog-react-native` | n/a / `>=4.69.0` | n/a | posthog-react-native 4.68.9 (major) | `node_modules/posthog-react-native` (8215) | via GHSA-86w9-cpqp-85rv |

`fixAvailable` values are npm's suggestions. Each is a major-version downgrade, and each was rejected.

### Table B — pre-change inventory (14 high, 2 moderate; `a857c8e`)

Source: `tempo-next-decisions/deps/baseline-audit-all.json` (SHA-256 `cd0da8ae6a40bc4ed7dd81856b333d97955a38243f2205ea5b6fe115490ab81a`). The pre-change audit is not in `sdk57-align/`; see Provenance. Re-run today on the `a857c8e` lock reproduces these 16 entries.

| Audit entry | Severity | Advisory IDs (GHSA) | npm entry range | Pre-change lock path, `a857c8e` (line) | Status at `c7ccad7` |
|---|---|---|---|---|---|
| `@expo/cli` | high | none of its own; inherits `@expo/code-signing-certificates`, `node-forge`, `zod` | `<=0.0.0-canary-20231123-1b19f96-4 \|\| >=0.0.1-canary-20231125-d600e44` | `node_modules/expo/node_modules/@expo/cli` (5318) | still flagged (Table A) |
| `@expo/code-signing-certificates` | high | none of its own; inherits `node-forge` | `*` | `node_modules/@expo/code-signing-certificates` (1230) | still flagged (Table A) |
| `@react-native-community/datetimepicker` | high | none of its own; inherits `expo` (optional peer) | `>=8.2.0` | `node_modules/@react-native-community/datetimepicker` (2721) | still flagged (Table A) |
| `@xmldom/xmldom` | high | `GHSA-6gmq-8vp8-gcm6`, `GHSA-6mj3-qw4j-hgrw`, `GHSA-g53g-w8rj-fmg7`, `GHSA-w2rr-34g9-rvrj`, `GHSA-4w3w-2rp5-g8jm`, `GHSA-c7q8-3ch8-vqpv`, `GHSA-27p8-2357-5qqv`, `GHSA-3px3-54cx-rmw9`, `GHSA-vr34-hp96-76pp`, `GHSA-6h8r-xr42-gp59`, `GHSA-8344-3jmq-59r6`, `GHSA-x4fp-j954-r2f4`, `GHSA-965w-775f-mr7g`, `GHSA-93r5-fhx6-vmg9` | `<=0.8.14 \|\| 0.9.0-beta.1 - 0.9.11` | `node_modules/@xmldom/xmldom` (3368); `node_modules/plist/node_modules/@xmldom/xmldom` (8049) | cleared: `node_modules/@xmldom/xmldom` 0.8.13 → 0.8.15; `node_modules/plist/node_modules/@xmldom/xmldom` 0.9.10 → 0.9.12 |
| `baseline-browser-mapping` | moderate | `GHSA-w5vr-8v7q-w6rv` | `>=2.0.0 <2.11.0` | `node_modules/baseline-browser-mapping` (3752) | cleared: `node_modules/baseline-browser-mapping` 2.10.41 → 2.11.33 |
| `brace-expansion` | high | `GHSA-q2hr-2g5m-vwhr`, `GHSA-qhr7-859c-m2p7`, `GHSA-6j4f-fj2g-mc7p` | `4.0.0 - 5.0.11` | `node_modules/brace-expansion` (3812) | cleared: `node_modules/brace-expansion` 5.0.9 → 5.0.12 |
| `browserslist` | high | `GHSA-c83g-rgw3-j3cx`, `GHSA-73wf-gq98-2v4g` | `<=4.28.6` | `node_modules/browserslist` (3836) | cleared: `node_modules/browserslist` 4.28.4 → 4.29.5 |
| `expo` | high | none of its own; inherits `@expo/cli` | `>=45.0.0-beta.1` | `node_modules/expo` (4839) | still flagged (Table A) |
| `expo-updates` | high | none of its own; inherits `@expo/code-signing-certificates` | `<=0.0.1-canary-20240418-8d74597 \|\| >=0.12.0` | `node_modules/expo-updates` (5256) | still flagged (Table A) |
| `http-cache-semantics` | high | `GHSA-ch52-4w7c-c8xp` | `<=4.2.0` | `node_modules/http-cache-semantics` (6008) | cleared: `node_modules/http-cache-semantics` 4.2.0 → 4.3.0 |
| `image-size` | high | `GHSA-5p2g-fcmc-qvqq`, `GHSA-w3rx-r6r6-pgpr` | `0.6.3 - 2.0.2` | `node_modules/image-size` (6106) | cleared: `node_modules/image-size` 1.2.1 removed |
| `node-forge` | high | `GHSA-86w9-cpqp-85rv` | `*` | `node_modules/node-forge` (7547) | still flagged (Table A) |
| `postcss-selector-parser` | moderate | `GHSA-rj75-hqrm-r3gf` | `<6.1.5` | `node_modules/postcss-selector-parser` (8212) | cleared: `node_modules/postcss-selector-parser` 6.1.4 → 6.1.5 |
| `posthog-react-native` | high | none of its own; inherits `expo-updates` (optional peer) | `>=4.69.0` | `node_modules/posthog-react-native` (8231) | still flagged (Table A) |
| `source-map-js` | high | `GHSA-68fv-2mgg-jv7q` | `1.0.0 - 1.2.1` | `node_modules/source-map-js` (9413) | cleared: `node_modules/source-map-js` 1.2.1 → 1.2.2 |
| `zod` | high | `GHSA-mrhx-c7xc-m3w5` | `<4.6.6` | `node_modules/zod` (10278) | still flagged (Table A) |

### Table C — advisory records (27 GHSA IDs)

Each record was read through `https://api.github.com/advisories/<GHSA>` with web_extract (a read-only GET). Advisory URLs are `https://github.com/advisories/<GHSA>`. The HTML advisory pages returned only the CVE title and CVSS text, not the affected or patched fields, so those fields come from the API record. GHSA-rj75-hqrm-r3gf was also checked in OSV (`https://api.osv.dev/v1/vulns/GHSA-rj75-hqrm-r3gf`) because the GitHub summary range is one string that does not show its split.

| GHSA | CVE | GitHub severity | Package (vulnerable range → first patched) | Used by (Table B entry) | Published | Verified by |
|---|---|---|---|---|---|---|
| `GHSA-27p8-2357-5qqv` | CVE-2026-83608 | high | `@xmldom/xmldom` >= 0.7.0, <= 0.8.14 → 0.8.15; `@xmldom/xmldom` >= 0.9.0, <= 0.9.11 → 0.9.12 | `@xmldom/xmldom` | 2026-09-08 | GitHub REST record (api.github.com/advisories) |
| `GHSA-3px3-54cx-rmw9` | CVE-2026-83609 | high | `@xmldom/xmldom` >= 0.9.0, <= 0.9.11 → 0.9.12 | `@xmldom/xmldom` | 2026-09-08 | GitHub REST record (api.github.com/advisories) |
| `GHSA-4w3w-2rp5-g8jm` | CVE-2026-83605 | high | `@xmldom/xmldom` >= 0.9.0, <= 0.9.10 → 0.9.11; `@xmldom/xmldom` >= 0.7.0, <= 0.8.13 → 0.8.14 | `@xmldom/xmldom` | 2026-09-08 | GitHub REST record (api.github.com/advisories) |
| `GHSA-5p2g-fcmc-qvqq` | CVE-2025-71329 | high | `image-size` >= 1.2.0, <= 2.0.2 → 2.0.3 | `image-size` | 2026-06-10 | GitHub REST record (api.github.com/advisories) |
| `GHSA-68fv-2mgg-jv7q` | CVE-2026-93749 | high | `source-map-js` >= 1.0.0, < 1.2.2 → 1.2.2 | `source-map-js` | 2026-09-18 | GitHub REST record (api.github.com/advisories) |
| `GHSA-6gmq-8vp8-gcm6` | CVE-2026-83610 | medium | `@xmldom/xmldom` >= 0.7.0, <= 0.8.14 → 0.8.15; `@xmldom/xmldom` >= 0.9.0, <= 0.9.11 → 0.9.12 | `@xmldom/xmldom` | 2026-09-02 | GitHub REST record (api.github.com/advisories) |
| `GHSA-6h8r-xr42-gp59` | CVE-2026-83611 | medium | `@xmldom/xmldom` >= 0.7.0, <= 0.8.14 → 0.8.15; `@xmldom/xmldom` >= 0.9.0, <= 0.9.11 → 0.9.12 | `@xmldom/xmldom` | 2026-09-08 | GitHub REST record (api.github.com/advisories) |
| `GHSA-6j4f-fj2g-mc7p` | CVE-2026-102276 | high | `brace-expansion` >= 4.0.0, < 5.0.10 → 5.0.10; `brace-expansion` >= 3.0.0, < 3.0.7 → 3.0.7; `brace-expansion` >= 2.0.0, < 2.1.5 → 2.1.5; `brace-expansion` < 1.1.19 → 1.1.19 | `brace-expansion` | 2026-09-29 | GitHub REST record (api.github.com/advisories) |
| `GHSA-6mj3-qw4j-hgrw` | CVE-2026-83612 | high | `@xmldom/xmldom` >= 0.9.0-beta.1, <= 0.9.11 → 0.9.12 | `@xmldom/xmldom` | 2026-09-08 | GitHub REST record (api.github.com/advisories) |
| `GHSA-73wf-gq98-2v4g` | CVE-2026-73088 | high | `browserslist` <= 4.28.6 → 4.28.7 | `browserslist` | 2026-09-01 | GitHub REST record (api.github.com/advisories) |
| `GHSA-8344-3jmq-59r6` | CVE-2026-83613 | high | `@xmldom/xmldom` >= 0.7.0, <= 0.8.14 → 0.8.15; `@xmldom/xmldom` >= 0.9.0, <= 0.9.11 → 0.9.12 | `@xmldom/xmldom` | 2026-09-08 | GitHub REST record (api.github.com/advisories) |
| `GHSA-86w9-cpqp-85rv` | CVE-2026-85393 | high | `node-forge` <= 1.4.0 → none listed | `node-forge` (also the final entry) | 2026-09-03 | GitHub REST record (api.github.com/advisories); HTML page title read |
| `GHSA-93r5-fhx6-vmg9` | CVE-2026-83614 | high | `@xmldom/xmldom` >= 0.7.0, <= 0.8.14 → 0.8.15; `@xmldom/xmldom` >= 0.9.0, <= 0.9.11 → 0.9.12 | `@xmldom/xmldom` | 2026-09-08 | GitHub REST record (api.github.com/advisories) |
| `GHSA-965w-775f-mr7g` | CVE-2026-83615 | high | `@xmldom/xmldom` >= 0.7.0, <= 0.8.14 → 0.8.15; `@xmldom/xmldom` >= 0.9.0, <= 0.9.11 → 0.9.12 | `@xmldom/xmldom` | 2026-09-08 | GitHub REST record (api.github.com/advisories) |
| `GHSA-c7q8-3ch8-vqpv` | CVE-2026-83616 | high | `@xmldom/xmldom` >= 0.7.0, <= 0.8.14 → 0.8.15; `@xmldom/xmldom` >= 0.9.0, <= 0.9.11 → 0.9.12 | `@xmldom/xmldom` | 2026-09-08 | GitHub REST record (api.github.com/advisories) |
| `GHSA-c83g-rgw3-j3cx` | CVE-2026-73089 | high | `browserslist` <= 4.28.6 → 4.28.7 | `browserslist` | 2026-09-01 | GitHub REST record (api.github.com/advisories) |
| `GHSA-ch52-4w7c-c8xp` | CVE-2026-93748 | high | `http-cache-semantics` <= 4.2.0 → none listed | `http-cache-semantics` | 2026-09-18 | GitHub REST record (api.github.com/advisories) |
| `GHSA-g53g-w8rj-fmg7` | CVE-2026-83606 | high | `@xmldom/xmldom` >= 0.9.0-beta.9, <= 0.9.10 → 0.9.11 | `@xmldom/xmldom` | 2026-09-08 | GitHub REST record (api.github.com/advisories) |
| `GHSA-mrhx-c7xc-m3w5` | CVE-2023-54404 | high | `zod` < 4.6.6 → 4.6.6 | `zod` (also the final entry) | 2026-10-01 | GitHub REST record (api.github.com/advisories); HTML page title read |
| `GHSA-q2hr-2g5m-vwhr` | CVE-2026-102277 | medium | `brace-expansion` >= 4.0.0, < 5.0.12 → 5.0.12; `brace-expansion` >= 3.0.0, < 3.0.9 → 3.0.9; `brace-expansion` >= 2.0.0, < 2.1.7 → 2.1.7; `brace-expansion` < 1.1.21 → 1.1.21 | `brace-expansion` | 2026-09-29 | GitHub REST record (api.github.com/advisories) |
| `GHSA-qhr7-859c-m2p7` | CVE-2026-102278 | high | `brace-expansion` >= 4.0.0, < 5.0.11 → 5.0.11; `brace-expansion` >= 3.0.0, < 3.0.8 → 3.0.8; `brace-expansion` >= 2.0.0, < 2.1.6 → 2.1.6; `brace-expansion` < 1.1.20 → 1.1.20 | `brace-expansion` | 2026-09-29 | GitHub REST record (api.github.com/advisories) |
| `GHSA-rj75-hqrm-r3gf` | CVE-2026-104844 | medium | `postcss-selector-parser` < 7.1.6 → 7.1.6 | `postcss-selector-parser` | 2026-10-05 | GitHub REST record (api.github.com/advisories); OSV record (api.osv.dev) for the split range |
| `GHSA-vr34-hp96-76pp` | CVE-2026-83618 | high | `@xmldom/xmldom` >= 0.9.10, <= 0.9.11 → 0.9.12 | `@xmldom/xmldom` | 2026-09-08 | GitHub REST record (api.github.com/advisories) |
| `GHSA-w2rr-34g9-rvrj` | CVE-2026-83607 | high | `@xmldom/xmldom` >= 0.9.0, <= 0.9.10 → 0.9.11; `@xmldom/xmldom` >= 0.7.0, <= 0.8.13 → 0.8.14 | `@xmldom/xmldom` | 2026-09-08 | GitHub REST record (api.github.com/advisories) |
| `GHSA-w3rx-r6r6-pgpr` | CVE-2025-71330 | high | `image-size` >= 0.6.3, <= 2.0.2 → 2.0.3 | `image-size` | 2026-06-10 | GitHub REST record (api.github.com/advisories) |
| `GHSA-w5vr-8v7q-w6rv` | CVE-2026-45819 | medium | `baseline-browser-mapping` >= 2.0.0, < 2.11.0 → 2.11.0 | `baseline-browser-mapping` | 2026-08-13 | GitHub REST record (api.github.com/advisories) |
| `GHSA-x4fp-j954-r2f4` | CVE-2026-83619 | high | `@xmldom/xmldom` >= 0.7.0, <= 0.8.14 → 0.8.15 | `@xmldom/xmldom` | 2026-09-08 | GitHub REST record (api.github.com/advisories) |

## Compatible fixes applied

Direct app dependency versions are unchanged. The only `package.json` change is the Metro override block (`git diff c7ccad7^ c7ccad7 -- mobile/package.json`). The pre-existing `postcss` and `uuid` overrides are unchanged, and `shell-quote` remains exactly `1.12.0`.

- `@xmldom/xmldom`: 0.8.13 → 0.8.15 (line 3368) and nested `node_modules/plist/node_modules/@xmldom/xmldom` 0.9.10 → 0.9.12 (line 8033). The advisories' first patched versions are 0.8.15 and 0.9.12 (14 GHSA IDs in Table C).
- `baseline-browser-mapping`: 2.10.41 → 2.11.33 (line 3752). GHSA-w5vr-8v7q-w6rv: `>=2.0.0 <2.11.0`, first patched 2.11.0.
- `brace-expansion`: 5.0.9 → 5.0.12 (line 3812). Three advisories; their 5.x first patched versions are 5.0.10, 5.0.11, and 5.0.12.
- `browserslist`: 4.28.4 → 4.29.5 (line 3836). GHSA-c83g-rgw3-j3cx and GHSA-73wf-gq98-2v4g: `<=4.28.6`, first patched 4.28.7. The browser-data packages moved with it, by name: `caniuse-lite` 1.0.30001800 → 1.0.30001819 (line 4017), `electron-to-chromium` 1.5.385 → 1.5.465 (line 4697), `node-releases` 2.0.50 → 2.0.60 (line 7546), and `update-browserslist-db` 1.2.3 → 1.3.4 (line 9882). No advisory is cited for these data packages.
- `http-cache-semantics`: 4.2.0 → 4.3.0 (line 6008). GHSA-ch52-4w7c-c8xp: `<=4.2.0`. The advisory record lists no first patched version, so the fixed version is **unverified**; 4.3.0 is outside the stated range.
- `postcss-selector-parser`: 6.1.4 → 6.1.5 (line 8196). GHSA-rj75-hqrm-r3gf: OSV lists two affected ranges, `<6.1.5` and `>=7.0.0 <7.1.6`, so 6.1.5 is outside the 6.x range. The GitHub REST record's single summary string, `< 7.1.6`, does not show that split. The pre-change npm entry reads `<6.1.5`.
- `source-map-js`: 1.2.1 → 1.2.2 (line 9388). GHSA-68fv-2mgg-jv7q: `>=1.0.0 <1.2.2`, first patched 1.2.2.
- Metro: see the next section.

### Metro pin — dependency hygiene, not an advisory fix

- **What:** `mobile/package.json` `overrides` sets `@react-native/community-cli-plugin` → `metro` 0.84.6. The plugin declares `metro ^0.84.3` (its package.json line 31).
- **Why (as recorded at `c7ccad7`):** upstream Metro 0.84.6 replaces the `image-size` dependency with an in-tree image-dimension parser. The fetched part of the upstream compare patch (`https://github.com/react/metro/compare/v0.84.4...v0.84.6.patch`, commit "fix(metro): vendor image dimension parsing (#1860)") removes `image-size` from `packages/metro/package.json`, and its description says the change also removes the `queue` dependency. The tool truncated the patch at 50,000 characters, so the rest was not read. The fetched part names no CVE or GHSA ID.
- **Category:** dependency hygiene. This revision does not claim the pin fixes an advisory.
- **Lock effect (verified against the lock diff):** 15 root Metro-family packages move 0.84.4 → 0.84.6: `metro`, `metro-babel-transformer`, `metro-cache`, `metro-cache-key`, `metro-config`, `metro-core`, `metro-file-map`, `metro-minify-terser`, `metro-resolver`, `metro-runtime`, `metro-source-map`, `metro-symbolicate`, `metro-transform-plugins`, `metro-transform-worker`, and `ob1` (lock lines 6996, 7048–7269, 7610). Two entries are removed: `image-size` 1.2.1 (line 6106 pre-change), and `queue` 6.0.2 (line 8390 pre-change), which only `image-size` required.
- **Scope:** The override is written under the plugin, but Metro packages are hoisted to the root and shared, so every root consumer now resolves to 0.84.6. The dependency declarations in the lock, and `npm ls --package-lock-only` on the `c7ccad7` copy, show: `react-native` → `@react-native/community-cli-plugin` → `metro` (overridden) and `metro-config`; `react-native` → `metro-runtime` and `metro-source-map` (declarations only); `@react-native/metro-config` → `metro-config` and `metro-runtime`; and `react-native-worklets` 0.10.1 (entry at line 8739) → `@react-native/metro-config` → `metro-config` → `metro`. Worklets declares no Metro dependency itself. It reaches these packages through its required peer on `@react-native/metro-config`.
- **Not changed: the Expo bundler.** `mobile/metro.config.js` → `expo/metro-config` (`require('@expo/metro-config')`) → `@expo/metro` 56.0.2 (line 1450) → nested `metro` 0.84.5 (line 1565) and its nested `metro-*` copies. None of these moved.
- **Advisory effect (observed, not the recorded reason):** `image-size` 1.2.1 had two high advisories in the pre-change audit, GHSA-5p2g-fcmc-qvqq and GHSA-w3rx-r6r6-pgpr (first patched 2.0.3). Removing it clears those two entries from the inventory. The recorded reason is the upstream change.

## Remaining advisories and action

### 1. node-forge — GHSA-86w9-cpqp-85rv / CVE-2026-85393 (High)

- **Affected:** `<= 1.4.0` (GitHub REST record, read in this revision). First patched: none listed. Registry `latest` is 1.4.0 (`https://registry.npmjs.org/node-forge/latest`), which is the locked version.
- **Advisory text:** the record says this is an incomplete fix for CVE-2026-33894 (that CVE was not fetched). Issue: RSA PKCS#1 v1.5 signature verification accepts extra nested `DigestAlgorithm` elements (CWE-347).
- **Paths in the lock:** `node_modules/node-forge` 1.4.0 (line 7531), required by `node_modules/@expo/code-signing-certificates` 0.0.6 (line 1230, `node-forge ^1.3.3`) and by `node_modules/expo/node_modules/@expo/cli` 57.0.32 (line 5318, `node-forge ^1.3.3`).
- **Reachability: developer-machine path, traced in this revision by reading source lines. Not run, not tested on a device.**
  1. The dev server creates the Expo Go manifest middleware: `mobile/node_modules/expo/node_modules/@expo/cli/build/src/start/server/BundlerDevServer.js:107`.
  2. `.../server/middleware/ExpoGoManifestHandlerMiddleware.js:115,119`: the client-sent `expo-expect-signature` header becomes `requestOptions.expectSignature`.
  3. `ExpoGoManifestHandlerMiddleware.js:152` calls `getCodeSigningInfoAsync`, defined at `.../build/src/utils/codesigning.js:173`.
  4. `codesigning.js:174–176` returns `null` unless that header is present.
  5. `codesigning.js:200–201`: if the header asks for keyid `expo-root`, call `getExpoRootDevelopmentCodeSigningInfoAsync` (`codesigning.js:211–253`).
  6. That function reads the EAS project ID from `exp.extra.eas.projectId` (`codesigning.js:213`, set in `mobile/app.json:101`). It uses a cached development certificate, or fetches one when online (the code comment says login is required). It returns `null` with no project ID, or with no cached certificate while offline.
  7. `ExpoGoManifestHandlerMiddleware.js:184–185`: if signing info exists, call `signManifestString` (`codesigning.js:398–402`), which calls `signBufferRSASHA256AndVerify` (`codesigning.js:401`).
  8. `mobile/node_modules/@expo/code-signing-certificates/build/main.js:200–208`: hash the manifest (201), sign it (202), verify that signature (203), and return base64 (207).
- **What the trace shows:** request input reaches node-forge only as the data being signed (the digest at main.js:201). It does not reach node-forge as a signature to verify. The only verify on this path (main.js:203) checks a signature that line 202 just produced with the same key pair. This is a reading of source lines, not a test.
- **Not on this path:** `validateSelfSignedCertificate` (main.js:176) is reached only from the configured-certificate branch (`codesigning.js:308`). That branch needs `updates.codeSigningCertificate`. `mobile/app.json:108–110` sets only `updates.url`, so `getProjectCodeSigningCertificateAsync` returns `null` (`codesigning.js:259–264`).
- **Open item (device check, not done):** whether Expo Go or a development build on a device reaches this path, and whether any other node-forge path runs at runtime. The developer-machine trace does not answer either question.
- **Action:** unchanged. No safe patched version or compatible override exists. Keep the SDK 57 graph; revisit when node-forge publishes a fix or Expo ships a compatible dependency. Do not pin 1.4.1 speculatively.

### 2. zod — GHSA-mrhx-c7xc-m3w5 / CVE-2023-54404 (High)

- **Affected:** `< 4.6.6`; first patched 4.6.6 (GitHub REST record, published 2026-10-01). Registry `latest` is 4.6.7 (read in this revision). Lock: `zod@3.25.76` (line 10253).
- **Issue:** oversized constrained-array validation can exhaust memory (CWE-770).
- **Path:** `node_modules/expo/node_modules/@expo/cli` 57.0.32 → `zod ^3.25.76` (its package.json line 98). Moving to 4.x would break that declared range.
- **Reachability:** inherited from Expo CLI (build and developer tooling). A text scan of app-side sources (`mobile/App.tsx`, `src`, `modules`, `plugins`, `scripts`, `tests`, `supabase`; 327 files, `node_modules` excluded) found no `zod`, `node-forge`, or `@expo/code-signing-certificates` import or require. Device runtime exposure is not indicated by this path, and was not tested.
- **Action:** unchanged. Wait for an Expo CLI release that accepts patched Zod, or assess it during a separately approved SDK migration. Do not force Zod 4 into the current CLI.

### Derived entries (no advisory of their own)

The audit also marks `@expo/cli`, `@expo/code-signing-certificates`, `expo`, `expo-updates`, `@react-native-community/datetimepicker`, and `posthog-react-native` because their dependency or peer paths inherit those two causes (Table A). The last two are direct app dependencies, but their entries are effects through Expo and Expo Updates, not separate advisories. The `datetimepicker` and `posthog-react-native` links are optional-peer edges (see M4 below). npm's `fixAvailable` choices include major SDK downgrades (for example Expo 44); they were rejected.

## Verification

This revision (2026-10-27, Asia/Manila; read-only):
- **Pre-change re-run:** `npm audit --package-lock-only --json` (with and without `--omit=dev`) on scratch copies of the `a857c8e` `package.json` and `package-lock.json`: 14 high + 2 moderate = 16 (all), 13 high + 2 moderate = 15 (prod). No install, no `node_modules`, and no changes to the worktree.
- **Final re-run:** the same command on the `c7ccad7` copies: 8 high, 0 other (all and prod). Entries and metadata match the saved `parent-audit-all.json`; the only difference is an added `@expo/cli` in the `effects` of `@expo/code-signing-certificates`.
- **Advisory records:** 27 GHSA IDs read through the GitHub REST advisory endpoint; GHSA-rj75-hqrm-r3gf also read through OSV.
- **Lock diff `a857c8e` → `c7ccad7`:** 27 version changes, 2 removals, 0 additions, no other field changes.
- **Code read at the cited lines:** `codesigning.js`, `ExpoGoManifestHandlerMiddleware.js`, `BundlerDevServer.js`, `@expo/code-signing-certificates/build/main.js`, `mobile/app.json`, and the `expo-updates` package and CLI imports.
- **Registry metadata:** `node-forge` latest 1.4.0; `zod` latest 4.6.7; `image-size@1.2.1` and `queue@6.0.2` version metadata has no `gypfile` and no install script.
- **Lock-only tree:** `npm ls --package-lock-only` on the `a857c8e` and `c7ccad7` copies, for the Metro shape.

Recorded at `c7ccad7` and not re-run here:
- `npm ci --no-audit --no-fund`: the offline attempt failed on the uncached `postcss-selector-parser@6.1.5` tarball; the online run succeeded (767 packages added; the `react-native-svg@15.15.4` patch applied).
- `npm run test`: 1449 passed, 0 failed. `npm run lint` and `npm run typecheck:tests`: passed.
- `EXPO_NO_DOTENV=1 npx expo install --check`: "Dependencies are up to date".
- `EXPO_NO_DOTENV=1 npx expo export --platform ios` (4,286 modules, 34 assets) and `--platform android` (4,312 modules, 35 assets): bundling only.
- `expo-doctor` was not run (not installed; no extra tool was installed).
- Context7's monthly quota was exhausted at the time; current Expo docs and GitHub advisories were used instead.

**Not checked in this revision:** iOS and Android runtime behavior (devices or simulators), OTA update delivery, and whether Expo Go or a development build on a device reaches the node-forge signing path.

## Provenance

- **Reviewed lock state:** commit `c7ccad7246f70bc5d00bcea9ccbd4f14fadee7be` (2026-10-27 09:36 +0800). Its `mobile/package-lock.json` SHA-256 is `5b944023091f28557424040629548fc26d3996732434536bc3e376589cf2feb7`, and its `mobile/package.json` SHA-256 is `d0b0557c7f1fe02e88ac662c4a3f31c77f3dd3d67f1611901b71279d7dd8c71e`. Pre-change lock (`a857c8e`): SHA-256 `17729b1edbdbb6c92e3d5c6aed5dba6cf53285f6227e3a36eaa33e9c5f35c018`.
- **Baseline (pre-change) audit date: 2026-10-27.** The file `tempo-next-decisions/deps/baseline-audit-all.json` was written 2026-10-27 09:08 (Asia/Manila); SHA-256 `cd0da8ae6a40bc4ed7dd81856b333d97955a38243f2205ea5b6fe115490ab81a`. The prod file `baseline-audit-prod.json` (written 09:08) is `04f22d16d65ec5c5afb2730dab802e57d4cd8a4e5e42923051e3ad82cef3b91b`.
- **Final audit (source of truth for Table A):** `parent-audit-all.json`, written 2026-10-27 09:56, SHA-256 `b0e5f47c24c97dcf0aadce0a970d8b5c5943278d50eb0560a7a06c0274d0c745`. `parent-audit-prod.json` has the same SHA-256 (the two files are byte-identical).
- **`sdk57-align/` has no pre-change audit.** Its `audit-all.json` (SHA-256 `d14cdc6de513e6934d264b2075dee68cf145a07df16046e11f31774ad8e44f58`, 20 entries: 14 high, 6 moderate) and `audit-prod.json` (SHA-256 `de68449ed623b62833225664c984839c53122d62d556af2ac518508d5ec9d6dd`, 19 entries) were written 2026-10-26 23:36, after an intermediate `npm install` (`install.log`, 23:35: "20 vulnerabilities (6 moderate, 14 high)"). Those counts do not match the before-counts, so these files are not the baseline. In that intermediate file the postcss-selector-parser range reads `<7.1.6`, while the 2026-10-27 baseline and today's re-run read `<6.1.5`; this revision does not explain the difference. `sdk57-align/before-package-lock.json` is also not the pre-change lock (it pins react-native 0.86.2).
- **Re-run files:** `impl2/triage-revised/work/lock-pre-a857c8e/audit-all.json` (SHA-256 `4cb9a3c528cf64005c7c4bb62165f5da13701c5d36a8ecd98ed84b1837e8fbcf`) and `audit-prod.json` (`a215fce208f897baf79692677d465f6c017c4b35ba4b974a3a60c8eda0b33c32`); `work/lock-post-c7ccad7/audit-all.json` and `audit-prod.json` (both `5edb5e511292b46a93fd953a3665992bcb4f24b60decac6f22c0d28fb44d7dd5`, identical bytes). Advisory records: `work/advisory-api-fetch.json`.
- **Re-run differences (no inventory change):** the pre-change re-run matches the saved baseline on every entry name, severity, range, and advisory URL. It differs in two `fixAvailable` values (node-forge, and `@expo/code-signing-certificates`: saved `expo-updates` 0.11.7, re-run `expo` 44.0.6) and in one `effects` list (`@expo/code-signing-certificates` gains `@expo/cli`). The final re-run differs from the saved parent file only in that `effects` list. No npm fix suggestion was taken.

## Lock change scope

- **Counts:** 27 version changes, 2 removals, 0 additions (`a857c8e` → `c7ccad7`). Package count goes from 790 to 788 non-root entries.
- **M3 (browser-data packages, by name):** `caniuse-lite` (line 4017), `electron-to-chromium` (line 4697), `node-releases` (line 7546), `update-browserslist-db` (line 9882). The other changed entries are the 15 Metro packages, `@xmldom/xmldom` (two entries), and `baseline-browser-mapping`, `brace-expansion`, `browserslist`, `http-cache-semantics`, `postcss-selector-parser`, and `source-map-js`.
- **M1 (`expo-updates`):** `expo-updates` 57.0.26 declares `@expo/code-signing-certificates` `^0.0.6` (`mobile/node_modules/expo-updates/package.json` line 31). Within `expo-updates`, that package is imported only by `cli/src/configureCodeSigningAsync.ts` (line 5) and `cli/src/generateCodeSigningAsync.ts` (line 6). No runtime JS file in `expo-updates` imports it. Its native code-signing sources are Swift (`ios/EXUpdates/CodeSigning/*.swift`) and Kotlin (`android/src/main/java/expo/modules/updates/codesigning/*.kt`); the file names were checked, not the logic.
- **M2 (full paths):** `mobile/app.json` (`projectId` line 101; `updates` lines 108–110), and `mobile/node_modules/expo/node_modules/@expo/cli`, nested under `expo` (lock line 5318).
- **M4 (peer edges):** the audit's `via` and `effects` fields include peer edges. `@react-native-community/datetimepicker` reaches `expo` through its optional peer `expo >=52.0.0` (peerDependencies line 2730; `peerDependenciesMeta` line 2736). `posthog-react-native` reaches `expo-updates` through its optional peer `expo-updates >= 0.25.0` (peerDependencies line 8235; meta line 8265). Both peers are optional. Twenty-nine packages in the lock declare `expo` as a required peer (for example `@expo/ui` at line 2175 and `expo-audio` at line 4936). None of them appears in the audit's `effects` for `expo`, which lists only `@react-native-community/datetimepicker`. This audit does not flag required-peer dependents. The reason is not established here.
- **M5:** All 27 changed and 2 removed lock entries are JavaScript or data packages (the installed copies of the 27 changed packages have no native-code markers; the two removed packages have no install script or gyp file in registry metadata), no native module version changed, so this lock change should not need a new native binary (inferred from the lock diff; not checked against a built binary or a device).
- **M6 (unverified items):** the first patched version for GHSA-ch52-4w7c-c8xp (none listed); CVE-2026-33894 (named in the node-forge advisory text, not fetched); the part of the upstream Metro patch beyond the first 50,000 characters the tool returned; and every device, runtime, and OTA claim, which this revision did not check.

## Sources

- GitHub REST advisory records (read in this revision): `https://api.github.com/advisories/<GHSA>` for the 27 IDs in Table C.
- OSV record (read in this revision): `https://api.osv.dev/v1/vulns/GHSA-rj75-hqrm-r3gf`.
- npm registry metadata (read in this revision): `https://registry.npmjs.org/node-forge/latest`, `https://registry.npmjs.org/zod/latest`, `https://registry.npmjs.org/image-size/1.2.1`, `https://registry.npmjs.org/queue/6.0.2`.
- Upstream Metro compare patch (fetched part only, read in this revision): `https://github.com/react/metro/compare/v0.84.4...v0.84.6.patch`.
- GitHub advisory HTML pages (title and CVSS text read in this revision): `https://github.com/advisories/GHSA-86w9-cpqp-85rv`, `https://github.com/advisories/GHSA-mrhx-c7xc-m3w5`.
- Carried over from `c7ccad7` (not re-fetched in this revision): Expo SDK 57 docs (`https://docs.expo.dev/versions/v57.0.0/sdk/expo/`), Expo CLI version validation (`https://docs.expo.dev/more/expo-cli/`), and npm `overrides` (`https://docs.npmjs.com/cli/v10/configuring-npm/package-json#overrides`).

## Open items

1. **Device check (not done):** whether Expo Go or a development build reaches the node-forge signing path on a device.
2. **node-forge:** no patched version exists, so there is no fix to apply.
3. **Zod:** the patched line is 4.x, which the current Expo CLI range excludes.
4. **Baseline provenance:** the pre-change audit is in `tempo-next-decisions/deps/`, not `sdk57-align/`. The 2026-10-26 intermediate file is not the baseline.
5. **Recorded results:** the Expo export, test, and lint results above were recorded at `c7ccad7` and were not re-run.
