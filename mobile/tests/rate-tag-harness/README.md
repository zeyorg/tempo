# Rate tag overlap reproduction

From `mobile`, run:

```sh
node tests/rate-tag-harness/rate-tag.cjs tag
node tests/rate-tag-harness/rate-tag.cjs serial
node tests/rate-tag-harness/rate-tag.cjs safety
node tests/rate-tag-harness/rate-tag.cjs boundary
```

This is an optional reproduction, not part of `npm test`. It requires the installed `react-reconciler` 0.31.0, which is transitive and not a declared project dependency. A clean dependency install is not guaranteed to provide it. Do not treat a missing package as a passing test. Before making this a mandatory test, adopt a supported, directly declared renderer and validate its React compatibility.

The tag, serial and safety modes check the real Rate screen with extracted AppRoot callbacks, the real persistence barrier, in-memory storage and mocked native controls. The tag and serial cases are controls. Safety invokes a tag callback during a held save; the custom host does not enforce the screen's native pointer-events lock, so this is a defensive mutation test, not proof a user can tap through the lock.

Boundary manually changes a boundary flag and generation during a held save, then saves a second rep. It does not execute the real sign-in or cloud-adoption callback. Its preservation assertions remain intentionally unchanged and currently fail. That is an unresolved controlled interleaving, not a demonstrated normal user journey. Trace and exercise a real boundary caller before treating it as an app defect or changing production for it.

These runs do not prove native touch delivery, device durability, cross-runtime coordination or the full AppRoot lifecycle. No feature flags are enabled by this harness.
