// Expo config plugin: adds build steps that put privacy manifests Apple requires into the archive (TEM-319).
//
// Runs as a build phase, not a Podfile hook: on Release builds the "[Hermes] Replace Hermes"
// phase re-extracts Pods/hermes-engine and would delete a file written during pod install.
// This phase runs after CocoaPods copies hermesvm.framework into XCFrameworkIntermediates and
// before the embed step copies it into the app, so the manifest goes into that copy.
// It also copies expo-file-system's own manifest into its resource bundle, which CocoaPods leaves out.
// Remove the Hermes step once React Native ships hermesvm.framework/PrivacyInfo.xcprivacy.

const { withXcodeProject } = require('expo/config-plugins');

const PHASE_NAME = 'SDK privacy manifests';
const HERMES_MARKER = 'hermesvm.framework';

// No tracking, no collected data. Hermes calls clock_gettime_nsec_np(CLOCK_UPTIME_RAW), a boot-relative
// clock, so SystemBootTime (35F9.1, elapsed time within the app) is declared as a precaution.
const PRIVACY_MANIFEST_LINES = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
  '<plist version="1.0">',
  '<dict>',
  '  <key>NSPrivacyTracking</key>',
  '  <false/>',
  '  <key>NSPrivacyTrackingDomains</key>',
  '  <array/>',
  '  <key>NSPrivacyCollectedDataTypes</key>',
  '  <array/>',
  '  <key>NSPrivacyAccessedAPITypes</key>',
  '  <array>',
  '    <dict>',
  '      <key>NSPrivacyAccessedAPIType</key>',
  '      <string>NSPrivacyAccessedAPICategorySystemBootTime</string>',
  '      <key>NSPrivacyAccessedAPITypeReasons</key>',
  '      <array>',
  '        <string>35F9.1</string>',
  '      </array>',
  '    </dict>',
  '  </array>',
  '</dict>',
  '</plist>',
];

// Fails the build if the framework is missing, rather than shipping without the manifest.
const SHELL_SCRIPT = [
  'set -e',
  'FW="${PODS_XCFRAMEWORKS_BUILD_DIR}/hermes-engine/Pre-built/hermesvm.framework"',
  '[ -d "$FW" ] || { echo "error: Hermes framework missing at $FW" >&2; exit 1; }',
  `cat > "$FW/PrivacyInfo.xcprivacy" <<'PLIST'`,
  ...PRIVACY_MANIFEST_LINES,
  'PLIST',
  'SRC="${SRCROOT}/../node_modules/expo-file-system/ios/PrivacyInfo.xcprivacy"',
  'DEST="${BUILT_PRODUCTS_DIR}/ExpoFileSystem/ExpoFileSystem_privacy.bundle"',
  '[ -f "$SRC" ] || { echo "error: expo-file-system manifest missing at $SRC" >&2; exit 1; }',
  '[ -d "$DEST" ] || { echo "error: ExpoFileSystem_privacy.bundle missing at $DEST" >&2; exit 1; }',
  'cp "$SRC" "$DEST/PrivacyInfo.xcprivacy"',
].join('\\n'); // Xcode stores script newlines as \n escapes inside the pbxproj string

function withHermesPrivacyManifest(config) {
  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const hostUuid = project.getFirstTarget().uuid;
    const hostTarget = project.pbxNativeTargetSection()[hostUuid];
    const shellPhases = project.hash.project.objects.PBXShellScriptBuildPhase ?? {};
    const alreadyAdded = (hostTarget.buildPhases ?? []).some(({ value }) =>
      String(shellPhases[value]?.shellScript ?? '').includes(HERMES_MARKER),
    );
    if (alreadyAdded) return config;

    project.addBuildPhase([], 'PBXShellScriptBuildPhase', PHASE_NAME, hostUuid, {
      shellPath: '/bin/sh',
      shellScript: SHELL_SCRIPT,
    });
    // Move it to the front: CocoaPods appends its copy and embed phases, which need the manifest in place.
    const phases = project.hash.project.objects.PBXNativeTarget[hostUuid].buildPhases;
    phases.unshift(phases.pop());
    return config;
  });
}

module.exports = withHermesPrivacyManifest;
