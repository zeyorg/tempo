# App Store Connect answers for app 6789775308 (TEM-313)

**Current content-rights update, 2026-11-12 20:44 Asia/Manila:** At the owner's explicit direction, App Store Connect's app-level declaration was set to `USES_THIRD_PARTY_CONTENT` and two subsequent API GETs confirmed it. The owner said they would obtain the source if Apple asks; the sound repository and license have not been independently verified. Earlier statements below that the field was unset are historical. No submission was made.

**Current subscription screenshot update, 2026-11-12 18:00 Asia/Manila:** The owner supplied the Premium paywall image and authorized attaching it for review. The original 924×2000 upload was rejected by Apple with `IMAGE_INCORRECT_DIMENSIONS`; the matching failed resource was removed after verifying its ID and state. A visually equivalent, uncropped RGB copy was resized to 1242×2688 and uploaded separately to annual, monthly and weekly subscription review-screenshot resources. Fresh API reads show each screenshot `COMPLETE`, linked to its plan, with the uploaded checksum matching; all three subscriptions now report `READY_TO_SUBMIT`. The image shows all three prices and billing periods with the annual plan selected; it is reviewer-facing. The app version remains `PREPARE_FOR_SUBMISSION`. This state does not establish successful sandbox purchase/restore testing, first-version attachment, resolution of trader-status flags or App Review approval. The original failure and successful readbacks are recorded in `subscription-review-screenshot-upload.json` and `subscription-review-screenshot-retry-1242.json`; historical missing-screenshot statements below are superseded.

**Mode:** read-only pass on 2026-11-09, then owner-approved edits on the same day. Section 18 lists every edit and its read-back. Nothing was submitted. The App Privacy label was republished with owner approval. Policy and Terms text stays with TEM-338 and TEM-342.

**App:** Tempo: Focus Trainer, Apple ID `6789775308`, bundle and SKU `com.tempo.focustrainer`.

**Release scope:** paid launch, confirmed by the owner on 2026-11-08. Three auto-renewable subscriptions with a 7-day free trial. A free-only release would need a new explicit owner scope decision.

**Baseline:** `origin/main` at `a4db702`.

**Read dates:** every App Store Connect row below records the date it was read. A row marked `Unknown` was not readable and is not guessed.

## How this was produced

- App Store Connect was read in the owner's signed-in session.
- The owner approved the edits in section 18 on 2026-11-09. Each edit was made in that session and read back.
- No Apple credential, API key, shared secret, contact value, or account detail is recorded here.
- Apple sources are linked where a rule drives an answer.

## 1. Listing text

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| App name | Tempo: Focus Trainer | Keep. It matches the bundle and the product vocabulary. | ASC, read 2026-11-09 |
| Subtitle | `Focus training for the return` (29 characters) | Keep. Under the 30-character limit and states the loop. | ASC, read 2026-11-09 |
| Promotional text | 148 characters; see the copy block below | Keep. It is within 170 characters and carries no price or trial promise. | ASC, read 2026-11-09 |
| Description | 2,019 characters; see the copy block below | Keep, subject to the two checks below. | ASC, read 2026-11-09 |
| Keywords | `deep work,adhd,procrastination,urge surfing,study timer,pomodoro,attention,discipline,self control` (98 characters) | Keep. Under 100 characters, comma-separated, no repeated app name. | ASC, read 2026-11-09 |
| Support URL | `https://focustempo.app` | Keep. It resolves. The support address `support@focustempo.app` appears in the policy. | ASC, read 2026-11-09 |
| Marketing URL | `https://focustempo.app` | Keep. | ASC, read 2026-11-09 |
| Copyright | `© 2026 Tempo` | Keep. | ASC, read 2026-11-09 |

Description checks before submission:

1. The description promises no specific price or trial length, only that prices and any eligible trial appear in the App Store purchase flow. That matches the three configured products.
2. The description promises no free Premium and no account-deletion behavior that the build does not implement. The 2026-11-08 pass says it does not.

### Current listing text (read 2026-11-09)

Promotional text, 148 characters:

```text
Tempo counts the return, not just the clock. A rep is one work block. An urge is the pull to leave. Name the escape route, surf it, and start again.
```

Description, 2,019 characters:

```text
Tempo is a focus trainer for people who can plan hard work but struggle to stay with it once discomfort shows up.

Most focus apps count the clock. Tempo counts the return.

A rep is one focused work block. An urge is the pull to break it, and it is not a failure. An escape route is what you would run to: the phone, a tab, the fridge. Naming the escape route makes it easier to skip. When an urge hits, Tempo helps you surf it, then counts the moment you come back.

Every finished rep lands as Clean, Returned, or Escaped:
- Clean: you stayed with the work.
- Returned: you left and came back. This still counts as a win.
- Escaped: you left and ended the rep.

Return-first scoring means Tempo rewards the comeback, not a perfect record.

WHAT YOU CAN DO
- Run a rep with a calm, visible timer.
- Start a Quick Rep in one tap when you do not want a setup flow.
- Surf an urge instead of quitting the moment it arrives.
- Name your escape routes and see which ones pull hardest.
- Watch your Focus Tank, your focus budget for the day.
- Build a streak out of honest reps.
- Review urges, returns, and your best focus windows in Analytics.

Tempo is quiet by design. No streak shaming and no noisy gamification. You log the rep, see what happened, and try the next one.

PREMIUM
Tempo is free to download. Premium is an optional auto-renewing subscription that unlocks deeper analytics: return trends, urge patterns, records, and rep history export. Prices and any eligible free trial are shown in the App Store purchase flow before you confirm. Payment is charged to your Apple Account, and the subscription renews unless canceled at least 24 hours before the end of the period. Cancel anytime in your Apple Account settings. Deleting the app does not cancel a subscription.

Tempo is a training tool, not medical care. It does not diagnose or treat any condition.

Privacy Policy: https://focustempo.app/privacy.html
Terms of Service: https://focustempo.app/terms.html

Questions or feedback: support@focustempo.app
```

Keywords, 98 characters:

```text
deep work,adhd,procrastination,urge surfing,study timer,pomodoro,attention,discipline,self control
```

## 2. Category

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Primary category | Productivity | Keep. The product is a focus and work-block timer, not a medical or fitness product. | ASC, read 2026-11-09 |
| Secondary category | None | Leave empty. A Health & Fitness secondary category would imply a health product and add review questions the app does not need. | ASC, read 2026-11-09 |

## 3. Age rating

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Age rating | 13+ via the explicit override. Saved 2026-11-09. The App Information page showed 16+ before the change and 13+ after. | Keep 13+. The Terms and the privacy policy both set 13 as the minimum age. Featurebase's own floor is 13. | ASC, read 2026-11-09; `docs/legal/terms-of-service.md:8,14`; `docs/legal/privacy-policy.md:155` |

The saved questionnaire answers are truthful to the content:

- No parental controls, age assurance, unrestricted web access, user-generated public content, social media, messaging, or advertising.
- All mature themes, sexuality, violence, gambling, and chance-based activities: none.
- No medical or treatment content.
- Health or wellness topics: no.

Apple computes a lower content rating from those answers. The 13+ override is the owner's alignment decision, not a content answer. No owner action remains.

The owner changed the minimum from 16+ to 13+ on 2026-11-09. The Featurebase board is enabled: `FEATUREBASE_FEEDBACK_ENABLED` is `true` in `mobile/src/shared/lib/featurebase.ts:8`, and TEM-321 is Done. Featurebase's own Terms (checked 2026-11-09) are a contract between CORDNET OÜ and the workspace owner and state no end-user minimum age. Featurebase's Privacy Policy, section 13, says its Services are not intended for children under 13, and its Google Play listing is rated 12+. Featurebase's floor is 13. The 13+ line now matches that floor. The earlier 16+ line was Tempo's own stricter policy choice, not a Featurebase obligation.

A 4+ rating would be truthful for the content and would make the app available to younger users, but it would contradict the 13+ minimum in the Terms and the privacy policy. Change those documents first (TEM-338 and TEM-342), then change the rating. Do not ship a 4+ rating while the Terms say 13+. The rating is a suitability label, not a discovery boost.

Apple does not enforce equality between the rating and the policy minimum. The risk is inconsistency and review questions, not an automatic rejection. Many apps pair a 4+ or 12+ rating with a 13+ Terms minimum.

## 4. Content rights

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Content rights | Not set ("Set Up Content Rights Information") | **Unresolved.** Do not answer No until the sound license is confirmed. | ASC, read 2026-11-09; `mobile/assets/sounds/`; `mobile/src/shared/lib/sounds.ts` |

The owner says the five MP3 files in `mobile/assets/sounds/` came from an open-source repository, but he is not sure of the license. "Open source" is not a license. It covers public domain, MIT, CC0, CC BY, CC BY-NC, and repos with no license at all. Some of those allow paid app distribution, some require attribution, and some forbid commercial use.

The truthful answers split three ways:

- If the license is permissive and allows commercial app distribution, answer **Yes, the app contains third-party content**, and confirm the rights. Add attribution if the license requires it.
- If the license forbids commercial use or the repo has no license, replace the files with sounds the owner creates or generates. Then answer **No third-party content**.
- If all five files are first-party or generated, answer **No third-party content**.

File count: `complete.mp3`, `target.mp3`, and `level up.mp3` are referenced by `sounds.ts`. `rep-complete.mp3` and `target-reached.mp3` are unreferenced, but `assetBundlePatterns` is `**/*`, so they may still ship. All five are in scope.

Owner action: send the repository URL or the license name, or replace the files.

## 5. Encryption and export compliance

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Export compliance | Answered `No` (`usesNonExemptEncryption: false`) on builds 26 to 30. Latest valid build is 30, uploaded 2026-09-22. Version 1.0 has no build attached. | **Keep: no non-exempt encryption.** The app uses standard HTTPS/TLS and Apple OS crypto only. `ITSAppUsesNonExemptEncryption` is `false`. No documentation upload is required for that answer. Confirm it on the TEM-332 build. | ASC, read 2026-11-09; `mobile/app.json:27`; `docs/export-compliance-encryption.md` |

The TEM-284 inventory found SHA-256 nonce/PKCE hashing (not data encryption) and native SecureStore for auth sessions. Expo Crypto includes AES-GCM, but the app does not call its encrypt or decrypt API. No custom cipher exists.

## 6. App Privacy answers

The label was republished on 2026-11-09 at 02:15 Pacific time and now lists seven data types:

| Field | Current ASC state | Source |
|---|---|---|
| Privacy policy URL | `https://focustempo.app/privacy.html` | ASC, read 2026-11-09 |
| User privacy choices URL | Empty | ASC, read 2026-11-09 |
| Data linked to you | Contact Info (Name, Email Address), Health & Fitness (Health), User Content (Other User Content), Identifiers (User ID, Device ID), Purchases (Purchase History) | ASC, read 2026-11-09 |
| Data used to track you | None. No ATT prompt. | ASC, read 2026-11-09 |

Purposes:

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

Analytics rows are not added. `ANALYTICS_COLLECTION_ENABLED` and `ANALYTICS_CONSENT_UI_ENABLED` are both `false` in the shipping source (`mobile/src/shared/constants/posthog.ts:12,14`). If analytics is enabled before submission, add Usage Data: Product Interaction, Diagnostics: Other Diagnostic Data, and the linked User ID row, then republish the policy first.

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
| Countries and regions | 175 territories, all available | Keep all 175. No exclusions. | ASC, read 2026-11-09 |
| New territories | `availableInNewTerritories: true` | Keep. | ASC, read 2026-11-09 |
| Release in | Available on App Release | Keep. The release mode is separate (section 15). | ASC, read 2026-11-09 |

Paid products need the Paid Apps Agreement active in every storefront. Availability alone does not make the subscriptions sellable.

## 9. Attached build

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Build | No build attached to version 1.0 | **Attach the verified production build from TEM-332.** Record the EAS build number and source commit from that build. Do not use the static `17` in `mobile/app.json:25` as candidate evidence. | ASC, read 2026-11-09; `mobile/app.json:25` |

TEM-300's archive is historical and applies to its old build only. The candidate-specific archive, manifest, extension, and toolchain checks belong to TEM-332.

## 10. DSA trader status

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| EU trader declaration | Incomplete. The App Information page shows "Set Up" under Digital Services Act. | **Trader: yes, but the trader identity is unresolved.** Tempo sells auto-renewable subscriptions, so the declaration applies. The account holder is Vicki Yao. Zachary Yao is 17, a minor in the Philippines. The trader must be the legal entity that holds the developer account. Do not declare Zachary as the trader until the account-holder and capacity position is confirmed. | ASC, read 2026-11-09; owner answer 2026-11-09; owner statement 2026-11-09 |

Apple publishes the trader's name, address, phone, and email on the EU App Store product page. Owner action: decide with the account holder whether the declaration is in Vicki Yao's name, or transfer the account first. Those values are identity data and are deliberately not recorded in this repo or in Linear.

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

The trial applies to all 175 territories, starts 2026-10-23, and has no end date. The prices match `mobile/src/shared/constants/paywall.ts:104-127`.

Current ASC state, read 2026-11-09: group `Tempo Premium` holds all three products. Each has an en-US name and description, the US price above, and a 1-week free trial. All three are `MISSING_METADATA` in Draft, are not attached to version 1.0, and have `submitWithNextAppStoreVersion` off. Family sharing is off.

Draft answer: keep the three products and their prices. The missing metadata is most likely the subscription review screenshot, which needs a build. After TEM-332 produces a build, add the review screenshot, attach all three to version 1.0, and set `submitWithNextAppStoreVersion`. TEM-297 runs the sandbox purchase, cancel, and restore check.

## 13. App Review notes

Saved 2026-11-09 and read back. The notes are 1,049 characters and contain no TODO. The contact fields are saved; their values are deliberately not recorded here. "Sign-in required" is off (`demoAccountRequired: false`).

The review contact is an operational contact. Apple does not require it to be the account holder or a legal signatory. The account holder remains Vicki Yao.

Saved notes:

```text
Tempo is a focus-training app. A rep is one timed work block. During a rep, an urge is the pull to leave. The user names the escape route, rides the urge, and returns. The outcomes are Clean (held focus), Returned (left and came back), and Escaped (left and did not return). Tempo counts the return, not only clock time.

Reviewing without an account: open the app, finish onboarding, and start a rep from Home. Guest mode covers the core rep loop, the Log, and settings. The analytics preview is visible, with Premium analytics locked.

An account is required only for purchase, restore, and cross-device sync. To test Premium, create an account in the app with any email address you control; sign-up sends a confirmation email. Then open the paywall from Settings or the locked analytics preview. The three plans are weekly, monthly, and annual. Each has a 7-day free trial for eligible new subscribers.

No credentials are included in these notes. If a pre-provisioned account is required for review, reply in App Review and one will be provided.
```

## 14. Support URL

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Support URL | `https://focustempo.app` | Keep. Confirm the page still offers a contact route (`support@focustempo.app`) before submission. | ASC, read 2026-11-09; `docs/legal/privacy-policy.md` |

## 15. Release mode

| Field | Current ASC state | Draft answer | Source |
|---|---|---|---|
| Release mode | `MANUAL`. Saved 2026-11-09. No earliest release date is set. | Keep manual release. The owner presses Release after approval, so launch day and marketing timing stay under his control. | ASC, read 2026-11-09 |

## 16. Go / no-go note

Done and evidence-backed:

- Age rating: 13+ override saved, questionnaire answered, read back.
- Release mode: manual, saved and read back.
- App Privacy: seven data types published, including Health and Purchase History.
- App Review contact and notes: saved and read back, sign-in not required.
- EULA: Apple Standard, confirmed by the owner on 2026-10-17 and re-read in ASC.
- Listing text, category, support URL, marketing URL, copyright, availability, and app price: populated and read.
- Monetization model and product identifiers: TEM-278, Done. Three products, US prices, and a 7-day trial are recorded and read back.
- Export compliance on existing builds: TEM-284, Done. No non-exempt encryption, supported by `docs/export-compliance-encryption.md`.

Still blocking submission:

- No build is attached to version 1.0. TEM-332 must produce and verify the candidate archive first.
- Content rights is unset and the sound license is unconfirmed.
- The Paid Apps Agreement is not signed. TEM-322 owns it.
- DSA trader status is incomplete, and the correct trader identity is unresolved because the account holder is Vicki Yao and Zachary is 17.
- The App Privacy label and the published policy do not match yet. The live policy still says 13+ and has no 30-day retention notice. TEM-338 and TEM-342 must publish first.
- Screenshots and previews are not uploaded.
- The three subscriptions are `MISSING_METADATA` and are not attached to version 1.0.
- The export answer must be confirmed on the TEM-332 build.

Not verifiable in this pass:

- DSA declaration details, screenshot sets, and the subscription review screenshot need the owner or a build.

No item in this document authorizes a submission. Every remaining step is an owner click in App Store Connect or a TEM-332 build.

## 17. Owner clicks still required

1. Content rights: send the sound repository URL or license, or replace the five MP3 files.
2. DSA: decide the trader identity with the account holder, then complete the declaration. If the account stays in Vicki Yao's name, the declaration belongs to her unless the account is transferred.
3. Agreements: accept the new Free Apps version, then sign the Paid Apps Agreement after the legal entity, tax, and banking details are current.
4. Build: attach the verified TEM-332 build and confirm its export answer.
5. Screenshots and previews: upload approved assets.
6. Privacy policy URL: keep the URL, but publish the approved text first (TEM-338 and TEM-342), then re-read the hosted page.
7. Subscriptions: add the review screenshot, attach all three to version 1.0, and set them to submit with the version.
8. Final submit: owner only.

## 18. Changes made on 2026-11-09 (owner-approved)

The owner approved agent edits on 2026-11-09. Each change was made in the signed-in App Store Connect session and read back.

| Item | Change | Result |
|---|---|---|
| Age rating | Questionnaire answered: every content item None, every capability No, health or wellness topics No. Override set to 13+. | Saved. App Information shows 13+. |
| Release mode | Changed from `AFTER_APPROVAL` to `MANUAL`. | Saved and read back as `MANUAL`. |
| App Privacy | Added Health (App Functionality) and Purchase History (App Functionality, Analytics). All linked, none tracking. | Saved. Seven data types. Label republished 2026-11-09 02:15. |
| App Review contact | Saved first name, last name, phone, and email. | Saved and read back. Values are not recorded here. |
| App Review notes | Replaced the notes with the section 13 draft and set `demoAccountRequired: false`. | Saved and read back. 1,049 characters, no TODO. |
| Subscriptions | Read only. All three have en-US names and descriptions, US prices $2.99, $7.99, and $39.99, and a 1-week free trial starting 2026-10-23. | Still `MISSING_METADATA`, not attached to version 1.0. |

Not done, and why:

- Content rights: the sound license is unconfirmed.
- Build and export compliance on the new candidate: waits on the verified TEM-332 build.
- Agreements, tax, banking, and DSA identity: owner identity or legal acceptance.
- Privacy policy and retention notice publication: TEM-338 and TEM-342.
- Screenshots and subscription review screenshot: need approved assets and a build.

## 19. Name placement and the account holder

The Apple account holder is Vicki Yao. Zachary Yao is 17, a minor in the Philippines. The owner wants to stay the public and product face as Zachary. Those two goals can coexist, but not in every field.

| Place | Current | Recommendation | Why |
|---|---|---|---|
| Apple Developer account holder | Vicki Yao | Keep Vicki | Apple's contracting party. The account is in her name. |
| App Store seller name | Vicki Yao, from the account | Keep Vicki | Displayed on the App Store and tied to the account. Changing it needs an account transfer or a legal entity. |
| DSA trader declaration | Unset | Vicki Yao or the legal entity | A legal declaration tied to the account holder. Do not declare a minor. |
| App Review contact | Zachary Yao | Keep Zachary | Operational review contact, not a legal signatory. |
| App Review notes | No personal name | No name | Fine as written. |
| Privacy policy operator line (`docs/legal/privacy-policy.md:6`) | Zachary Yao | Decision needed | A minor as operator and controller is unconfirmed. Options: Vicki as operator, or Zachary with Vicki named as parent and guardian. |
| Privacy policy controller line (`docs/legal/privacy-policy.md:8`) | Zachary Yao | Decision needed | Same as the operator line. |
| Privacy policy privacy contact (`docs/legal/privacy-policy.md:170,186,198`) | Zachary Yao | Keep Zachary | A contact route, not a signature. |
| Terms contracting party (`docs/legal/terms-of-service.md:6,116`) | Zachary Yao | Decision needed | A minor may not be able to enter the agreement. Options: Vicki as the contracting party, or Zachary with Vicki as guardian. |
| PostHog DPA signer (`docs/legal/vendor-dpas/README.md:9`) | Zachary Yao | Accepted as-is 2026-11-09 | The owner accepts the signed DPA and does not want it reopened. |
| Support email | `support@focustempo.app` | Keep | No personal name. |
| Copyright | `© 2026 Tempo` | Keep | No personal name. |

This is a legal capacity question, not a data-entry question. I cannot confirm that a minor can sign the Terms, the PostHog DPA, or the DSA declaration. Decide with Vicki and, if needed, a lawyer. TEM-338 and TEM-342 own any policy or Terms text change. TEM-313 only records the DSA field and the App Review contact.

Owner decision 2026-11-09: the PostHog DPA stays as signed and is not reopened. Within TEM-313, the DSA trader declaration is Vicki's. The App Store seller name follows the account holder. Agreements, tax, and banking are TEM-322 and are not tracked here.

The App Store seller name is not editable in App Store Connect. It follows the account holder or the legal entity.
