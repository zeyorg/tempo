# Rate tag overlap reproduction

From `mobile`, run:

```sh
node tests/rate-tag-harness/run.cjs
```

This is an optional reproduction, not part of `npm test`. It requires the installed `react-reconciler` 0.31.0, which is transitive and not a declared project dependency. A clean dependency install is not guaranteed to provide it. Do not treat a missing package as a passing test. Before making this a mandatory test, adopt a supported, directly declared renderer and validate its React compatibility.

The tag-only and serial-save controls should pass. The overlap case currently fails with a nonzero exit when the rendered and persisted tag disappears. It mounts the real Rate screen using a custom React host, extracts current AppRoot callbacks, and uses the real persistence barrier and storage code with in-memory native storage. The fixture stubs other AppRoot dependencies, including the operation guard. It does not test owner changes, bypass paths, native touch delivery, or the full AppRoot lifecycle. A device test is needed for native behavior.
