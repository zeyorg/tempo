# App Store Connect open-items check — 2026-11-12

**Later content-rights update, 20:44 Asia/Manila:** The owner explicitly directed setting the declaration to uses third-party content, acknowledging that the sound source/license has not been verified and saying they would obtain the source if Apple asks. The API PATCH was accepted; the first immediate GET still returned null, while two subsequent GETs returned `USES_THIRD_PARTY_CONTENT`. This records the owner's declaration, not independent verification of the sound license or necessary rights. No app submission was made. The older null finding below is historical.

Read-only API and website checks at approximately 18:32 Asia/Manila. No App Store Connect state was changed. The API does not expose every interface or review requirement, so an item not visible here is not automatically complete or a confirmed blocker.

## Confirmed open or unset

- **Version build:** iOS version 1.0 is `PREPARE_FOR_SUBMISSION`, with manual release, and its `build` relationship returned no build. Eleven builds were listed, including at least two `VALID` and non-expired builds (29 and 30); this does not verify which build is the intended release candidate, its behavior, or its export-compliance status.
- **Public screenshots:** the en-US version localization returned zero App Store screenshot sets and zero preview sets. A public screenshot set is separate from subscription review screenshots. This read does not establish the status of screenshot sets in every other locale, or whether video previews are required.
- **Content rights:** the app's `contentRightsDeclaration` attribute returned null. The correct declaration and rights for third-party content need verification; do not infer the correct answer from null.

  Follow-up: Apple's [App Information reference](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/) says apps containing, showing or accessing third-party content must have the necessary rights or otherwise be legally permitted to use it in each applicable country or region. [App Review Guideline 5.2.1](https://developer.apple.com/app-store/review/guidelines/#intellectual-property) says not to use protected third-party material without permission, and says apps should be submitted by the owner or licensee of the relevant rights. Apple's [submission instructions](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app/) require required metadata before submission, but these sources did not establish that a null content-rights declaration independently blocks this particular app. No attempt was made to submit. The current sound files have an unverified source/license; open-source access alone does not establish that no one holds rights or that every use is permitted.

  Additional search: a [developer's App Store listing fix](https://github.com/oayre22-ui/pixel-drift-racers-app/pull/1) lists the missing content-rights declaration among its reported “Unable to Add for Review” errors, alongside missing screenshots and a privacy URL. A separate [developer issue](https://github.com/chadkhalil21-svg/American-Rider-Commercial/issues/332) similarly lists a missing declaration among submission requirements. These are other developers' reports, not a validation of Tempo's current account or proof of an Apple rule in every case. Treat the field as likely required and resolve it accurately; do not claim Tempo was tested for submission.
- **Availability flags:** 175/175 app territory rows are marked available; all 175 include `CANNOT_SELL` and `AVAILABLE_FOR_SALE_UNRELEASED_APP`, and 27 include `TRADER_STATUS_NOT_PROVIDED`. These are Apple's status values. `CANNOT_SELL` does not by itself identify the cause, and selection is not proof of current sale eligibility.

## Confirmed saved

- **Listing metadata:** a fresh full API sweep returned 50/50 app-info and 50/50 version localizations matching the local drafts for the seven uploaded fields. The US name and subtitle are `Focus Training: Tempo` / `Stop Procrastination`.
- **Subscriptions:** weekly, monthly and annual all report `READY_TO_SUBMIT`. Their review screenshot assets were read back `COMPLETE` earlier on 2026-11-12; the supplied paywall image was used for all three.
- **Review information:** a review-detail resource exists; contact fields and review notes are populated, and `demoAccountRequired` is false. This does not test the onboarding, account or purchase path.
- **Age-rating API:** the declaration exists; messaging/chat and user-generated-content values returned false and the override returned `THIRTEEN_PLUS`. Some unrelated attributes are null; that does not establish they are required or unanswered in Apple's UI. UI completion still needs verification.
- **Release and pricing:** the version returns manual release; the app price schedule previously returned a free customer price point on 2026-11-12. That price check was not repeated at 18:32.
- **Submission:** version remains `PREPARE_FOR_SUBMISSION` and the app review-submissions list returned zero entries.

## Requires separate verification

- Check in the ASC interface whether the three subscriptions are attached to the first app version; `READY_TO_SUBMIT` alone does not prove attachment. Sandbox purchase, cancellation and restoration have not been established by these reads.
- Check current Agreements, Tax and Banking; the published privacy label; the age-rating interface; and any device screenshots/icons or privacy questions Apple requires. Prior notes recorded some of these as open or completed, but they were not freshly verified by the public API in this pass.
- The public privacy page returned HTTP 200 and still mentions age 13; no explicit `30 days` or `30-day` wording was found in this limited text search. Whether its wording matches current processing and the App Privacy label requires a separate review; absence of a particular phrase alone does not establish noncompliance.
- Current app source uses English outcome labels. The 50 App Store localizations do not establish in-app language support or native fluency of all listing translations.

Sources: App Store Connect API resources for app 6789775308, editable iOS version 1.0, its app info, review detail, build relationship and en-US localization; subscription group 22502549; app territory availability; and the live privacy URL. The history of the owner-authorized listing and subscription review-screenshot uploads is in `locale-status.md` and `docs/release/tem-313-asc-answers.md`.
