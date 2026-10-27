# Lessons

- When Zey asks to capture a product concept as a Linear issue, treat that as planning/backlog authorization only. Do not include the feature in the active implementation batch or create code, schema, branches, or worktrees unless implementation is requested separately.
- When RevenueCat and purchases are explicitly deferred, exclude monetization wiring, pricing, and paywall behavior from the app-quality verdict. Judge the core native product separately and keep recommendations inside that scope.
- When Tempo's native mobile surface diverges from Expo web, do not promote a web-only layout or interaction failure to a mobile release blocker. Separate web findings, use Zey's confirmed device evidence, and keep a product/function audit centered on native behavior and source-backed risks.
- If a UI motion requirement says users should notice a pulse or breathing cue, tune it for perception in the running app, not just code correctness or static screenshots. Capture multiple frames and make the delta obvious enough at normal viewing distance.
- When tuning circular segmented UI, verify the lowest and highest segment counts. A gap that solves high-count overlap can look oversized when there are only two segments.
- When onboarding already teaches the product's core behavioral loop, do not replace inaccurate progression copy with a qualification rule. Remove it and disclose mechanics contextually at the progression surface, plan choice, and completion result.
- For dense circular progress rings, rounded stroke caps can make segments read like pills and exaggerate gaps. Test flat caps when the UI should feel precise and dial-like.
- If a user asks for "smooth corners" on arc segments, prefer filled arc paths with `cornerRadius` over SVG stroke caps. Stroke caps are all-or-nothing and cannot express a small radius.
- 2026-06-25: For merge-only PR requests, trust Zey's merge brief unless current GitHub status contradicts it. Query only narrow status fields (`mergeable`, `isDraft`, `statusCheckRollup`, branch names), merge green PRs, and inspect full comments/bodies only when checks fail, conflicts appear, or Zey asks. Do not treat old CodeRabbit review history as current blockers or make speculative fixes from stale bot comments.
- For Tempo Expo/React Native Web Playwright in isolated worktrees, a `mobile/node_modules` junction caused visibility failures; the same feature source passed after switching to a physical copy. Use a physical copy of the existing dependency tree for E2E runs (`robocopy`; no `npm install`).

# Liquid Glass navigation

- A successful native compile does not prove the material composition. Verify the exact artifact on-device before calling Liquid Glass visuals complete.
- For SwiftUI glass morphing, use a unique `glassEffectID` per destination and change the hierarchy inside an animation transaction; reusing one ID produces unstable transitions.
- For native-only audit findings, separate source confirmation, automated regression coverage, and physical-device verification. Never call Android/iOS behavior fully verified when no corresponding native build or device was exercised; implement the safe source fix, flag device QA as deferred, and keep the issue open.
- When an online best-practice audit exposes safe, in-scope hardening work, carry those findings through implementation and fresh verification. Separate genuinely blocked provider/plan or physical-device checks instead of leaving actionable fixes as a report.
- Do not infer that an emergency urge surf counts as a Clean rep from its stored `completed` value. Trace `isEmergencyUrge` through each metric consumer, preserve the storage/history contract, and test actual displayed totals.
- Report npm audit results from the exact retained manifest and lockfile. Label scratch `npm audit fix` experiments separately, and never present their lower count as the applied candidate's result.
- Keep current release gates scoped to iOS when Zey says Android is not being built. Android source existing in the repo is not authorization to add Android builds or owner QA requirements.
- When Zey approves a plain-language engineering recommendation, record it as resolved and implement it; do not re-present its internal API or policy details as unanswered owner choices.
