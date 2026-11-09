# App Store Connect answers for app 6789775308 (TEM-313)

**Mode:** read-only. No store setting was changed, nothing was submitted, and nothing was published. Policy and Terms text is out of scope here and stays with TEM-338 and TEM-342.

**App:** Tempo: Focus Trainer, Apple ID `6789775308`, bundle and SKU `com.tempo.focustrainer`.

**Release scope:** paid launch, confirmed by the owner on 2026-11-08. Three auto-renewable subscriptions with a 7-day free trial. A free-only release would need a new explicit owner scope decision.

**Baseline:** `origin/main` at `a4db702`.

**Read dates:** every App Store Connect row below records the date it was read. A row marked `Unknown` was not readable and is not guessed.

## How this was produced

- App Store Connect was read in the owner's signed-in browser session.
- No Apple credential, API key, shared secret, or account detail is recorded here.
- The owner enters every value in App Store Connect. This document is the draft and the evidence, not a store change.
- Apple sources are linked where a rule drives an answer.

## 1. Listing text

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| App name | Tempo: Focus Trainer | Keep. It matches the bundle and the product vocabulary. | ASC, read 2026-11-09 |
| Subtitle | `Focus training for the return` (29 characters) | Keep. Under the 30-character limit and states the loop. | ASC, read 2026-11-09 |
| Promotional text | See the copy block below (148 characters on 2026-11-08) | Keep. It is within 170 characters and carries no price or trial promise. | ASC, read 2026-11-09 |
| Description | See the copy block below (2,019 characters on 2026-11-08) | Keep, subject to the two checks below. | ASC, read 2026-11-09 |
| Keywords | `deep work,adhd,procrastination,urge surfing,study timer,pomodoro,attention,discipline,self control` (98 characters) | Keep. Under 100 characters, comma-separated, no repeated app name. | ASC, read 2026-11-09 |
| Support URL | `https://focustempo.app` | Keep. It resolves. The support address `support@focustempo.app` appears in the policy. | ASC, read 2026-11-09 |
| Marketing URL | `https://focustempo.app` | Keep. | ASC, read 2026-11-09 |
| Copyright | `© 2026 Tempo` | Keep. | ASC, read 2026-11-09 |

Description checks before submission:

1. The description must not promise a free trial that the products do not offer. The 7-day trial is configured on all three products, so a truthful trial sentence is allowed.
2. The description must not promise free Premium or account deletion behavior that the build does not implement. The 2026-11-08 pass says it does not.

### Copy blocks

The exact current text is quoted in the read-back section after the 2026-11-09 read. The description and promotional text are not rewritten here, because TEM-313 is a tracker and not a store-copy change.

## 2. Category

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Primary category | Productivity | Keep. The product is a focus and work-block timer, not a medical or fitness product. | ASC, read 2026-11-09 |
| Secondary category | None | Leave empty. A Health & Fitness secondary category would imply a health product and add review questions the app does not need. | ASC, read 2026-11-09 |

## 3. Age rating

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Age rating | Not set | **16+ via the explicit override.** The Terms and the privacy policy both set 16 as the minimum age, and Apple says an app with a EULA age minimum should align its rating with that minimum. | ASC, read 2026-11-09; `docs/legal/terms-of-service.md:8,14`; `docs/legal/privacy-policy.md:155` |

The questionnaire answers stay truthful to the content:

- No parental controls, age assurance, unrestricted web access, user-generated public content, social media, messaging, or advertising.
- All mature themes, sexuality, violence, gambling, and chance-based activities: none.
- No medical or treatment content.
- Apple computes 4+ from those answers. The 16+ override is the owner's alignment decision, not a content answer.

Owner action: select the override in App Store Connect. The agent does not save it.

## 4. Content rights

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Content rights | Not set | **No third-party content.** The app does not contain, show, or access third-party content. Illustrations, icons, and sound files are first-party assets. The bundled Source Serif 4 fonts are open-source (SIL OFL). | ASC, read 2026-11-09; `mobile/assets/`, `mobile/src/shared/lib/sounds.ts` |

One evidence gap: the repository has no recorded provenance or license file for the four MP3 files in `mobile/assets/sounds/`. If any sound came from a stock library, the owner must confirm the license before answering No. If the sounds are first-party or generated, no action is needed.

## 5. Encryption and export compliance

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Export compliance | Answered `No` (`usesNonExemptEncryption: false`) on builds 26 to 30. Latest valid build is 30, uploaded 2026-09-22. | **Keep: no non-exempt encryption.** The app uses standard HTTPS/TLS and Apple OS crypto only. `ITSAppUsesNonExemptEncryption` is `false`. No documentation upload is required for that answer. | ASC, read 2026-11-09; `mobile/app.json:27`; `docs/export-compliance-encryption.md` |

The TEM-284 inventory found SHA-256 nonce/PKCE hashing (not data encryption) and native SecureStore for auth sessions. Expo Crypto includes AES-GCM, but the app does not call its encrypt or decrypt API. No custom cipher exists.

## 6. App Privacy answers

Current published label, read from App Store Connect:

| Field | Current ASC state | Source |
|---|---|---|
| Privacy policy URL | `https://focustempo.app/privacy.html` | ASC, read 2026-11-09 |
| Data types | Other User Content, User ID, Name, Device ID, Email Address. All linked, all used for App Functionality. No Purchase History. No user privacy choices URL. | ASC, read 2026-11-09 |
| Tracking | No data used to track. No ATT prompt. | ASC, read 2026-11-09 |

Draft label for the paid release:

| Apple category | Tempo data | Linked | Tracking | Purpose |
|---|---|---|---|---|
| Contact Info: Email Address | Account email | Yes | No | App Functionality |
| Contact Info: Name | Apple-provided name on first sign-in | Yes | No | App Functionality |
| User Content: Other User Content | Reps, urges, goals, reflections, parked thoughts, shutdown notes, tomorrow's task, feedback | Yes | No | App Functionality |
| Health & Fitness: Health | Anxiety and Fatigue labels and notes that may reveal health information | Yes | No | App Functionality |
| Identifiers: User ID | Supabase account ID and the Live Activity account link | Yes | No | App Functionality |
| Identifiers: Device ID | Stable install ID and Live Activity device ID | Yes | No | App Functionality |
| Purchases: Purchase History | RevenueCat and Apple purchase and entitlement data | Yes | No | App Functionality, Analytics |

Data not collected: Precise Location, Contacts, Photos or Videos, Audio Data, Browsing History, Search History, Advertising Data, Sensitive Info, and Financial Info (Payment Info). Apple processes payments.

Analytics rows: **do not add them.** `ANALYTICS_COLLECTION_ENABLED` and `ANALYTICS_CONSENT_UI_ENABLED` are both `false` in the shipping source (`mobile/src/shared/constants/posthog.ts:12,14`). If analytics is enabled before submission, add Usage Data: Product Interaction, Diagnostics: Other Diagnostic Data, and the linked User ID row, then republish the policy first.

Open legal items that the owner still has to accept:

- Health classification of the Anxiety and Fatigue labels.
- Purchase History as a linked data type.
- Whether Supabase request logs produce coarse location.

These are recorded in `docs/legal/app-store-privacy-answers-draft.md` and stay owner decisions.

Policy URL gate: the live page is still the July 2026 text with 13+ wording and no 30-day retention notice. TEM-338 publishes the approved text and TEM-342 handles the retention notice and purge. Do not submit until the label and the published page describe the same build.

## 7. Configured EULA

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| License agreement | Apple's Standard License Agreement | **Keep Apple's Standard EULA.** No custom EULA text. The Terms stay linked from the description. TEM-273 stays Backlog for a later custom agreement. | ASC, read 2026-11-09; `docs/legal/critical-policy-audit.md:37` |

## 8. Availability

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Countries and regions | 175, all selected | Keep all 175. No exclusions. | ASC, read 2026-11-09 |
| Release in | Available on App Release | Keep. The release mode is separate (section 15). | ASC, read 2026-11-09 |

Paid products need the Paid Apps Agreement active in every storefront. Availability alone does not make the subscriptions sellable.

## 9. Attached build

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Build | No build attached | **Attach the verified production build from TEM-332.** Record the EAS build number and source commit from that build. Do not use the static `17` in `mobile/app.json:25` as candidate evidence. | ASC, read 2026-11-09; `mobile/app.json:25` |

TEM-300's archive is historical and applies to its old build only. The candidate-specific archive, manifest, extension, and toolchain checks belong to TEM-332.

## 10. DSA trader status

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| EU trader declaration | Unknown. The read endpoint returned 404, so the state was not readable. | **Trader: yes.** Tempo sells auto-renewable subscriptions, so the trader declaration applies. Declare the individual or sole proprietor trading as Tempo, country Philippines, contact `support@focustempo.app`. | ASC, read 2026-11-09; owner answer 2026-11-09 |

Owner action: enter the legal name, address, and phone in App Store Connect. Those values are identity data and are deliberately not recorded in this repo or in Linear.

## 11. Paid Apps Agreement

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Paid Apps Agreement | Not present. Only the Free Apps agreement is listed. | No draft answer. This is an owner click after the legal entity and banking details are current. | ASC, read 2026-11-09 |
| Free Apps Agreement | In effect, but flagged `NewAgreementAvailable`. | Owner accepts the new version in Business. | ASC, read 2026-11-09 |

Without the Paid Apps Agreement, the three subscriptions cannot go live even if every other row is complete. TEM-322 owns the agreement, tax, and banking work.

## 12. Subscription products

Pinned by the TEM-278 decision on 2026-10-23:

| Product ID | Period | US price | Trial |
|---|---|---|---|
| `com.tempo.focustrainer.premium.weekly` | 1 week | $2.99 | 7-day free introductory offer |
| `com.tempo.focustrainer.premium.monthly` | 1 month | $7.99 | 7-day free introductory offer |
| `com.tempo.focustrainer.premium.annual` | 1 year | $39.99 | 7-day free introductory offer |

The trial applies to all 175 countries and regions, starts 2026-10-23, and has no end date. The prices match `mobile/src/shared/constants/paywall.ts:104-127`.

Current ASC state, read 2026-11-09: group `Tempo Premium` holds all three products. Each is `MISSING_METADATA` (Draft), not attached to the next version, family sharing off. Prices and introductory offers were not read and are `Unknown`.

Draft answer: keep the three products and their prices. Before any purchase test, confirm each product is in the Ready to Submit state, has the introductory offer attached, and is included in the first version. TEM-297 runs the sandbox purchase, cancel, and restore check.

## 13. App Review notes

Current state read from App Store Connect: notes are populated (885 characters on 2026-11-08) and contain an owner TODO for reviewer credentials. The App Review contact fields are empty, and "Sign-in required" is on.

Draft notes, no credentials:

```text
Tempo is a focus-training app. A rep is one timed work block. During a rep, an urge is the pull to leave. The user names the escape route, rides the urge, and returns. The outcomes are Clean (held focus), Returned (left and came back), and Escaped (left and did not return). Tempo counts the return, not only clock time.

Reviewing without an account: open the app, finish onboarding, and start a rep from Home. Guest mode covers the full rep loop, the Log, analytics, and settings.

An account is required only for purchase, restore, and cross-device sync. To test Premium, create an account in the app with any email address you control; sign-up sends a confirmation email. Then open the paywall from Settings or the locked analytics preview. The three plans are weekly, monthly, and annual. Each has a 7-day free trial for eligible new subscribers.

No credentials are included in these notes. If a pre-provisioned account is required for review, reply in App Review and one will be provided.
```

Owner action: fill the first name, last name, phone, and email in App Review contact information. Those are identity data and are not recorded here.

## 14. Support URL

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Support URL | `https://focustempo.app` | Keep. Confirm the page still offers a contact route (`support@focustempo.app`) before submission. | ASC, read 2026-11-09; `docs/legal/privacy-policy.md` |

## 15. Release mode

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Release mode | `AFTER_APPROVAL` (automatic release after App Review). No earliest release date is set. | **Switch to manual release.** The owner presses Release after approval, so launch day and marketing timing stay under his control. | ASC, read 2026-11-09 |

Changing the release mode is an owner click. The agent does not change it.

## 16. Go / no-go note

Done and evidence-backed:

- Monetization model and product identifiers: TEM-278, Done. Three products and a 7-day trial are recorded.
- Privacy answers: drafted from the TEM-299 inventory. The label needs the Health and Purchase History additions.
- Export compliance: TEM-284, Done. No non-exempt encryption, supported by `docs/export-compliance-encryption.md`.
- EULA: Apple Standard, confirmed by the owner on 2026-10-17 and re-read in ASC.
- Category, listing text, support URL, marketing URL, copyright, and availability: populated on 2026-11-08.
- Age rating decision: 16+ override approved by the owner on 2026-11-09.

Still blocking submission:

- No build is attached. TEM-332 must produce and verify the candidate archive first.
- The Paid Apps Agreement is not signed. TEM-322 owns it.
- DSA trader status is incomplete. The owner must enter his identity data.
- App Review contact information and reviewer access are incomplete.
- The App Privacy label still omits Health and Purchase History, and the published policy still says 13+ with no retention notice. TEM-338 and TEM-342 must publish first.
- Screenshots and previews: state `Unknown`, not read.
- The age rating and content rights answers are not saved in App Store Connect. The owner must enter them.
- The release mode is still automatic. The draft recommends manual.

Not verifiable in this pass:

- DSA trader status, subscription prices and offers, and screenshot sets were not readable in this pass and stay `Unknown`.
- All other rows were read on 2026-11-09 from the App Store Connect web API in the owner's session, using read-only GET requests.

No item in this document authorizes a store change, a submission, or a publication. Every remaining step is an owner click in App Store Connect.

## 17. Owner clicks still required

1. Age rating: select the 16+ override.
2. Content rights: confirm the sound-file provenance, then answer No third-party content.
3. Export compliance: already answered No on existing builds. Confirm it on the TEM-332 build.
4. App Privacy: add Health and Purchase History. Do not add analytics rows while collection is off.
5. DSA: complete the trader declaration with legal name, address, and phone.
6. Agreements: accept the new Free Apps version, then sign the Paid Apps Agreement after the legal entity, tax, and banking details are current.
7. App Review: fill the contact fields and paste the draft notes.
8. Release mode: switch to manual release.
9. Build: attach the verified TEM-332 build.
10. Screenshots and previews: upload approved assets.
11. Privacy policy URL: keep the URL, but publish the approved text first (TEM-338), then re-read the hosted page.
12. Subscription products: fill the missing metadata so all three leave `MISSING_METADATA`, confirm prices and the 7-day offer, and attach them to version 1.0.

## 18. Changes made on 2026-11-09 (owner-approved)

The owner approved agent edits on 2026-11-09. Each change was made through the App Store Connect web API in the owner's session, and the response was read back.

| Item | Change | Result |
|---|---|---|
| Age rating | Questionnaire answered: every content item None, every capability No, health or wellness topics No. Override set to 16+. | Saved, read back as `SIXTEEN_PLUS`. |
| Release mode | Changed from `AFTER_APPROVAL` to `MANUAL`. | Saved. |
| App Privacy | Added Health (App Functionality), Purchase History (App Functionality, Analytics). All linked, none tracking. | Saved. Label republished 2026-11-09 02:15 PST. |
| App Review notes | Draft notes and `demoAccountRequired: false` attempted. | Not saved. ASC requires the contact first name, last name, phone, and email in the same save. Owner enters those, then pastes the section 13 notes. |
| Subscriptions | Read only. All three have en-US names and descriptions, US prices $2.99, $7.99, $39.99, and a 1-week free trial starting 2026-10-23. | Still `MISSING_METADATA`, most likely the review screenshot, which needs a build. |

Not done, and why:

- Content rights: waits on the owner confirming the provenance of the four sound files.
- Build and export compliance: waits on the verified TEM-332 build.
- Agreements, tax, banking, DSA identity, and App Review contact data: owner identity or legal acceptance.
