// Expo config plugin: adds the privacy manifest Apple requires for the Hermes engine (TEM-319).
//
// Runs as a build phase, not a Podfile hook: on Release builds the "[Hermes] Replace Hermes"
// phase re-extracts Pods/hermes-engine and would delete a file written during pod install.
// This phase runs after CocoaPods copies hermesvm.framework into XCFrameworkIntermediates and
// before the embed step copies it into the app, so the manifest goes into that copy.
// Remove this plugin once React Native ships hermesvm.framework/PrivacyInfo.xcprivacy.

const { withXcodeProject } = require('expo/config-plugins');

const PHASE_NAME = 'Hermes privacy manifest';
const HERMES_MARKER = 'hermesvm.framework';

// No tracking, no collected data, no required-reason API categories. Checked against the
// built Hermes binary: no Apple-listed API symbols or strings, and no networking imports.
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
  '  <array/>',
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
