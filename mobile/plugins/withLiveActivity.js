// Expo config plugin that wires up the TempoWidget extension for Live Activities.
//
// What it does:
//   1. Adds NSSupportsLiveActivities + NSSupportsLiveActivitiesFrequentUpdates
//      to the main app's Info.plist
//   2. Copies mobile/modules/TempoWidget/ source files into ios/TempoWidget/
//   3. Adds the TempoWidget extension target to the Xcode project
//   4. Sets build settings (bundle ID, deployment target, Swift version)
//   5. Embeds the extension in the main app target
//   6. Compiles modules/TempoLiveActivityAttributes.swift into the main app
//      target. It's a plain struct (not a Module subclass), so it can't live
//      in modules/inline/ — the inline-modules autolinker treats every file
//      in a watched directory as a module class and would fail to compile it.
//
// Runs during: npx expo prebuild (or eas build, which prebuild first)
// Safe to re-run: idempotent — skips target creation if already present

const { withDangerousMod, withXcodeProject, withInfoPlist } = require('expo/config-plugins');
const path = require('path');
const fs = require('fs');

const WIDGET_TARGET = 'TempoWidget';
const DEPLOYMENT_TARGET = '16.4';
const GOOGLE_MODULAR_PODS = [
  "  pod 'GoogleUtilities', :modular_headers => true",
  "  pod 'RecaptchaInterop', :modular_headers => true",
];
const RESOURCE_BUNDLE_SIGNING_PATCH = [
  "    installer.target_installation_results.pod_target_installation_results.each do |_pod_name, target_installation_result|",
  '      target_installation_result.resource_bundle_targets.each do |resource_bundle_target|',
  '        resource_bundle_target.build_configurations.each do |config|',
  "          config.build_settings['CODE_SIGNING_ALLOWED'] = 'NO'",
  '        end',
  '      end',
  '    end',
].join('\n');

// ─── Step 1: Info.plist ───────────────────────────────────────────────────────

function withLiveActivityInfoPlist(config) {
  return withInfoPlist(config, (config) => {
    config.modResults.NSSupportsLiveActivities = true;
    config.modResults.NSSupportsLiveActivitiesFrequentUpdates = true;
    return config;
  });
}

function withGoogleSignInPodfile(config) {
  return withDangerousMod(config, [
    'ios',
    async (config) => {
      const podfilePath = path.join(config.modRequest.platformProjectRoot, 'Podfile');
      if (!fs.existsSync(podfilePath)) return config;

      let podfile = fs.readFileSync(podfilePath, 'utf8');
      if (
        GOOGLE_MODULAR_PODS.every((line) => podfile.includes(line)) &&
        podfile.includes("CODE_SIGNING_ALLOWED'] = 'NO'")
      ) {
        return config;
      }

      const insertAfter = '  use_expo_modules!';
      const linesToInsert = GOOGLE_MODULAR_PODS.filter((line) => !podfile.includes(line)).join('\n');
      podfile = podfile.includes(insertAfter)
        ? podfile.replace(insertAfter, `${insertAfter}\n\n${linesToInsert}`)
        : `${podfile.trimEnd()}\n\n${linesToInsert}\n`;

      if (!podfile.includes("CODE_SIGNING_ALLOWED'] = 'NO'")) {
        podfile = podfile.includes('post_install do |installer|')
          ? podfile.replace(/post_install do \|installer\|\n/, `post_install do |installer|\n${RESOURCE_BUNDLE_SIGNING_PATCH}\n`)
          : `${podfile.trimEnd()}\n\npost_install do |installer|\n${RESOURCE_BUNDLE_SIGNING_PATCH}\nend\n`;
      }

      fs.writeFileSync(podfilePath, podfile);
      return config;
    },
  ]);
}

// ─── Step 2 & 3: Xcode project ────────────────────────────────────────────────

function withLiveActivityXcode(config) {
  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const platformRoot = config.modRequest.platformProjectRoot; // .../ios/
    const projectRoot = config.modRequest.projectRoot;           // .../mobile/

    // ── Idempotency guard ──
    const allTargets = Object.values(project.pbxNativeTargetSection() || {});
    if (allTargets.some((t) => t && t.name === WIDGET_TARGET)) {
      return config;
    }

    const bundleId = `${config.ios?.bundleIdentifier ?? 'com.tempo.focus'}.widget`;
    const developmentTeam = config.ios?.appleTeamId ?? process.env.EXPO_APPLE_TEAM_ID ?? '3879GPB4L5';

    // ── Copy source files into ios/TempoWidget/ ──
    const srcDir = path.join(projectRoot, 'modules', 'TempoWidget');
    const dstDir = path.join(platformRoot, WIDGET_TARGET);
    fs.mkdirSync(dstDir, { recursive: true });

    const widgetFiles = fs.readdirSync(srcDir).filter((f) => !f.startsWith('.'));
    for (const file of widgetFiles) {
      fs.copyFileSync(path.join(srcDir, file), path.join(dstDir, file));
    }

    // ── Add target ──
    const widgetTarget = project.addTarget(
      WIDGET_TARGET,
      'app_extension',
      WIDGET_TARGET,
      bundleId,
    );

    // ── Add source files to a PBX group ──
    const swiftFiles = widgetFiles.filter((f) => f.endsWith('.swift'));
    const widgetGroup = project.addPbxGroup(
      swiftFiles,
      WIDGET_TARGET,
      WIDGET_TARGET,
    );

    // Attach group to the project's main group
    const firstProject = project.getFirstProject().firstProject;
    project.addToPbxGroup(widgetGroup.uuid, firstProject.mainGroup);

    // ── Add Swift source files to the Sources build phase ──
    project.addBuildPhase(
      swiftFiles,
      'PBXSourcesBuildPhase',
      'Sources',
      widgetTarget.uuid,
    );

    // ── Embed the extension in the main app ──
    // ── Configure build settings for the widget target ──
    const buildConfigs = project.pbxXCBuildConfigurationSection();
    const targetConfigList =
      project.pbxNativeTargetSection()[widgetTarget.uuid]?.buildConfigurationList;
    const configListId = targetConfigList?.value ?? targetConfigList;

    if (configListId) {
      const configList = project.pbxXCConfigurationList()?.[configListId];
      const configIds = (configList?.buildConfigurations ?? []).map((c) => c.value);

      for (const configId of configIds) {
        const cfg = buildConfigs[configId];
        if (!cfg?.buildSettings) continue;

        Object.assign(cfg.buildSettings, {
          PRODUCT_BUNDLE_IDENTIFIER: bundleId,
          DEVELOPMENT_TEAM: developmentTeam,
          SWIFT_VERSION: '5.9',
          IPHONEOS_DEPLOYMENT_TARGET: DEPLOYMENT_TARGET,
          TARGETED_DEVICE_FAMILY: '"1,2"',
          INFOPLIST_FILE: `${WIDGET_TARGET}/TempoWidget-Info.plist`,
          SKIP_INSTALL: 'YES',
          APPLICATION_EXTENSION_API_ONLY: 'YES',
          ALWAYS_EMBED_SWIFT_STANDARD_LIBRARIES: 'NO',
        });
      }
    }

    return config;
  });
}

// ─── Step 6: shared attributes struct into the main target ────────────────────

function withLiveActivityAttributesInMainTarget(config) {
  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const platformRoot = config.modRequest.platformProjectRoot; // .../ios/
    const projectRoot = config.modRequest.projectRoot;           // .../mobile/
    const fileName = 'TempoLiveActivityAttributes.swift';

    const mainTarget = project.getFirstTarget();
    const dstPath = path.join(platformRoot, fileName);

    // ── Idempotency guard ──
    if (fs.existsSync(dstPath)) {
      return config;
    }

    fs.copyFileSync(path.join(projectRoot, 'modules', fileName), dstPath);

    // The main target already has a Sources build phase (from the CNG
    // template) — addSourceFile()/addToPbxSourcesBuildPhase() appends to it.
    // addBuildPhase() (used above for the brand-new widget target) instead
    // creates a fresh phase, which produced a duplicate on this pre-existing
    // target and broke `pod install`'s post_install hook.
    const firstProject = project.getFirstProject().firstProject;
    project.addSourceFile(fileName, { target: mainTarget.uuid }, firstProject.mainGroup);

    return config;
  });
}

// ─── Compose ──────────────────────────────────────────────────────────────────

module.exports = function withLiveActivity(config) {
  config = withLiveActivityInfoPlist(config);
  config = withGoogleSignInPodfile(config);
  config = withLiveActivityXcode(config);
  config = withLiveActivityAttributesInMainTarget(config);
  return config;
};
