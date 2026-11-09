# Where "Vicki Yao" Is Mentioned

> **Update 2026-11-09:** The legal operator is Zachary Yao, operating as Tempo. Vicki Yao manages the App Store account and is not the legal operator. The table below is a historical audit. Its names and line numbers are superseded by the current policy and Terms.

Audit of every place the operator's personal legal name appears across both the app repo and the focustempo.app website repo, so exposure is tracked in one place instead of scattered across documents. Compiled July 18, 2026.

## ⚠️ Real change happening today

The current *live* website privacy policy (`tempo (1)/privacy.html`, before this session's merge) deliberately does **not** name the operator — it says "We are not a company yet — Tempo is operated by an individual developer." Nobody visiting focustempo.app today sees the name "Vicki Yao."

The merged policy being published in this session **does** include it, because GDPR Art. 13 and RA 10173's Compliance-Officer-for-Privacy requirement both call for identifying the actual controller/officer by name, not just a brand name — and the app-side Privacy Policy already named her before this session started. Merging the two documents into one carries that naming over to the public website for the first time. If you'd rather keep the name off the live site, say so before the deploy step and we can use a role-based contact (e.g., "Tempo's Compliance Officer for Privacy, reachable at support@focustempo.app") instead of the personal name on the public-facing HTML specifically, while keeping it in the underlying legal documents.

## This repo (`tempo`) — `docs/legal/`

| File | Line | Context |
|---|---|---|
| `privacy-policy.md` | 8 | "Tempo... is operated by Vicki Yao, 2F Jupiter Place..." (controller identification) |
| `privacy-policy.md` | 10 | "Tempo (operated by Vicki Yao) is the **data controller**" (GDPR) |
| `privacy-policy.md` | 119 | "Our Compliance Officer for Privacy is Vicki Yao" (RA 10173 requirement) |
| `privacy-policy.md` | 137 | Contact block: "Tempo, operated by Vicki Yao" |
| `terms-of-service.md` | 8 | "an agreement between you and Vicki Yao, operating as Tempo..." |
| `terms-of-service.md` | 92 | Apple minimum-terms §8, developer contact info: "Tempo, operated by Vicki Yao" |
| `terms-of-service.md` | 112 | Contact block: "Tempo, operated by Vicki Yao" |

Every mention is paired with the same business address (2F Jupiter Place, 136-138 Jupiter Street, Makati City, Philippines) and support@focustempo.app — no other personal detail (phone, personal email, ID number) appears anywhere.

## Website repo (`tempo (1)`)

Before this session: **zero mentions** — confirmed by grep across the whole project.

After this session's merge, the new `privacy.html` and `terms.html` will carry the same mentions as the markdown source above (same sections, same count) — I haven't written those files yet as of this check; this list will need one more pass after they're generated to confirm the count matches exactly.

## Not checked

- `mobile/` app source code (screens, components) — a personal name in UI copy is a different kind of exposure than a legal document; didn't scan for it since nothing in this session's work touched UI copy. Say the word if you want that swept too.
- Any other repos/domains outside `tempo` and `tempo (1)`.
