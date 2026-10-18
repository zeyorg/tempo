# iOS export-compliance encryption inventory

**Scope:** Tempo mobile first-party source and direct app dependencies, with an iOS App Store export-compliance decision. This is engineering evidence for [TEM-313](https://linear.app/tempofocus/issue/TEM-313/track-app-store-connect-answers-and-go-live-steps-for-owner-run-items); the owner still completes the App Store Connect questionnaire.

## Finding

Keep `ITSAppUsesNonExemptEncryption` set to `false` in `mobile/app.json:18-20`. The reviewed first-party source contains no custom cipher or app-level data-encryption flow. The app does use platform secure storage and HTTPS/TLS, performs standard SHA-256 nonce/PKCE operations, and includes Expo Crypto's AES-GCM capability backed by Apple's CryptoKit, although app source does not call that API. Apple says encryption limited to the Apple operating system requires no App Store Connect encryption documentation; Expo likewise documents `usesNonExemptEncryption: false` for SecureStore. No change to the declaration or follow-up issue is indicated by this source audit.

## Inventory

| Use | Evidence | Classification |
|---|---|---|
| Apple Sign-In nonce | `mobile/src/supabase/auth.ts:275-293`; `expo-crypto` is direct dependency `mobile/package.json:37`. App creates a UUID nonce and hashes it with SHA-256 before native Apple sign-in, then sends the raw nonce to Supabase for token verification. | Random generation and hashing, not encryption of app data. Standard platform crypto. |
| Supabase PKCE | `@supabase/supabase-js` is direct dependency `mobile/package.json:29`; `mobile/src/supabase/client.ts:35-45` selects `flowType: 'pkce'`. Its installed `@supabase/auth-js` implementation at `mobile/node_modules/@supabase/auth-js/src/lib/helpers.ts:252-308` generates a verifier and an S256 challenge using Web Crypto when available. | Auth challenge/hash, not encryption. If global `crypto` is absent, this SDK version uses `Math.random` for the verifier; if Web Crypto hashing is unavailable, it falls back to a plain challenge. Runtime availability was not assessed here. Neither path encrypts app data. |
| Auth session at rest | `expo-secure-store` is direct dependency `mobile/package.json:44`; `mobile/src/supabase/client.ts:4,29-45` uses it for native Supabase auth storage. Expo's iOS implementation uses Keychain Services (`mobile/node_modules/expo-secure-store/ios/SecureStoreModule.swift:112-181`). | Apple OS Keychain protection, not a custom cipher. Expo's SDK 57 SecureStore documentation explicitly shows `usesNonExemptEncryption: false` for this use. |
| Expo Crypto AES capability | `expo-crypto` is direct dependency `mobile/package.json:37`; its module config registers `AesCryptoModule` (`mobile/node_modules/expo-crypto/expo-module.config.json:2-7`), and its podspec includes its Swift sources (`mobile/node_modules/expo-crypto/ios/ExpoCrypto.podspec:20-24`). The iOS module uses `CryptoKit` `AES.GCM.seal/open` (`mobile/node_modules/expo-crypto/ios/AES/AesCryptoModule.swift:1-3,58-63,150-205`). | The dependency contains an AES-GCM API backed by Apple's CryptoKit. No first-party app source calls `encryptAsync`/`decryptAsync` or the AES APIs; the API is an unused capability, not an app data-encryption flow. Even if compiled into the app, the implementation is Apple's OS crypto, not proprietary encryption. |
| Supabase backend transport | `@supabase/supabase-js` is direct dependency `mobile/package.json:29`; app setup is in `mobile/src/supabase/client.ts:7-13,35-45`. Production EAS profile is `mobile/eas.json:33-42` (the configured Supabase URL scheme was checked without printing its value). | Supabase JS uses the configured HTTPS endpoint in the production profile; transport encryption is standard TLS, not app-layer encryption. If the URL is missing, the client disables configured sync and uses only a localhost placeholder. |
| Apple/Google sign-in transport | `@react-native-google-signin/google-signin` and `expo-apple-authentication` are direct dependencies (`mobile/package.json:26,33`); native SDKs are configured in `mobile/app.json:47-54`; integration is in `mobile/src/supabase/auth.ts:218-243,267-303`. Google/Apple identity tokens are passed to Supabase Auth. | Authentication and provider transport are delegated to the native SDKs; the app does not implement token encryption. Provider SDK transport is treated as standard HTTPS/TLS and was not packet-traced. Token signatures and nonce checks are authentication mechanisms, not encryption. |
| Expo Updates transport | `expo-updates` is a direct dependency (`mobile/package.json:48`); its configured endpoint is `mobile/app.json:103-105`. | HTTPS/TLS. A targeted search found no Expo Updates code-signing certificate/configuration in mobile app config. |
| SecureStore on Android | Expo SDK 57 SecureStore documentation describes Android Keystore-backed AES-GCM storage. | Platform storage encryption on Android; noted for completeness, but it does not determine the iOS Info.plist declaration. |
| Test-only crypto stub | `mobile/tests/run-tests.cjs:6-12` uses Node `crypto.randomBytes` to stub a native module for tests. | Test harness only; not shipped app code. |

A search of first-party `mobile/src`, `mobile/modules`, and `mobile/plugins` found no custom cipher, key-management implementation, or AES encrypt/decrypt call. The only first-party crypto API calls found are the Apple Sign-In nonce generation and SHA-256 digest above, plus SecureStore access. The generated `mobile/ios` directory and a production IPA were not present in this worktree, so this is a source/dependency audit, not an archive inspection; provider SDK internals were not exhaustively audited.

## Search and verification evidence

Searches covered `Crypto.*`, `SecureStore.*`, `crypto.*`, `aesEncryptAsync`, `aesDecryptAsync`, `encryptAsync`, `decryptAsync`, `createCipher`, `createDecipher`, `digestStringAsync`, `randomUUID`, `SHA256`, `HMAC`, `RSA`, `CryptoKit`, `CommonCrypto`, `SecKey`, `CCCrypt`, `AES`, and Expo Updates code-signing configuration. Installed source was inspected for Expo Crypto, Expo SecureStore, and Supabase Auth JS.

The production EAS build profile and all other build profiles resolve the Supabase URL scheme to HTTPS. The current shell has no `EXPO_PUBLIC_SUPABASE_URL`; no `.env` files were read, and the profile check printed only URL schemes.

Apple's current guidance says `ITSAppUsesNonExemptEncryption` should be `NO` when the app uses no encryption or only exempt forms, and lists encryption limited to Apple's operating system as requiring no App Store Connect encryption documentation. Expo SDK 57's SecureStore guide recommends the false setting for SecureStore use. Those sources and the inventory above support the existing `false` value.

## References

- [Apple: Complying with Encryption Export Regulations](https://developer.apple.com/documentation/security/complying_with_encryption_export_regulations)
- [Apple: Export compliance documentation for encryption](https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption)
- [Apple: Overview of export compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance/)
- [Expo SDK 57: SecureStore](https://docs.expo.dev/versions/v57.0.0/sdk/securestore/)
- [Expo SDK 57: Crypto](https://docs.expo.dev/versions/v57.0.0/sdk/crypto/)
- [Expo SDK 57: `usesNonExemptEncryption` config](https://docs.expo.dev/versions/v57.0.0/config/app/#usesnonexemptencryption)
