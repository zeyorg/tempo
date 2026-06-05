// Expo config plugin that wires up the TempoWidget extension for Live Activities.
//
// What it does:
//   1. Adds NSSupportsLiveActivities + NSSupportsLiveActivitiesFrequentUpdates
//      to the main app's Info.plist
//   2. Copies mobile/modules/TempoWidget/ source files into ios/TempoWidget/
//   3. Adds the TempoWidget extension target to the Xcode project
//   4. Sets build settings (bundle ID, deployment target, Swift version)
//   5. Embeds the extension in the main app target
//
// Runs during: npx expo prebuild (or eas build, which prebuild first)
// Safe to re-run: idempotent — skips target creation if already present

const { withXcodeProject, withInfoPlist } = require('@expo/config-plugins');
const path = require('path');
const fs = require('fs');

const WIDGET_TARGET = 'TempoWidget';
const DEPLOYMENT_TARGET = '16.2';

// ─── Step 1: Info.plist ───────────────────────────────────────────────────────

function withLiveActivityInfoPlist(config) {
  return withInfoPlist(config, (config) => {
    config.modResults.NSSupportsLiveActivities = true;
    config.modResults.NSSupportsLiveActivitiesFrequentUpdates = true;
    return config;
  });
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
    const relPaths = swiftFiles.map((f) => path.join(WIDGET_TARGET, f));

    const widgetGroup = project.addPbxGroup(
      relPaths,
      WIDGET_TARGET,
      WIDGET_TARGET,
    );

    // Attach group to the project's main group
    const firstProject = project.getFirstProject().firstProject;
    project.addToPbxGroup(widgetGroup.uuid, firstProject.mainGroup);

    // ── Add Swift source files to the Sources build phase ──
    project.addBuildPhase(
      relPaths,
      'PBXSourcesBuildPhase',
      'Sources',
      widgetTarget.uuid,
    );

    // ── Embed the extension in the main app ──
    const mainTarget = project.getFirstTarget();
    project.addBuildPhase(
      [`"${WIDGET_TARGET}.appex"`],
      'PBXCopyFilesBuildPhase',
      'Embed App Extensions',
      mainTarget.uuid,
      '13', // dstSubfolderSpec 13 = App Extensions
    );

    // ── Configure build settings for the widget target ──
    const buildConfigs = project.pbxXCBuildConfigurationSection();
    const configListId =
      project.pbxNativeTargetSection()[widgetTarget.uuid]?.buildConfigurationList;

    if (configListId) {
      const configList = project.pbxXCConfigurationListSection()[configListId];
      const configIds = (configList?.buildConfigurations ?? []).map((c) => c.value);

      for (const configId of configIds) {
        const cfg = buildConfigs[configId];
        if (!cfg?.buildSettings) continue;

        Object.assign(cfg.buildSettings, {
          PRODUCT_BUNDLE_IDENTIFIER: bundleId,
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

// ─── Compose ──────────────────────────────────────────────────────────────────

module.exports = function withLiveActivity(config) {
  config = withLiveActivityInfoPlist(config);
  config = withLiveActivityXcode(config);
  return config;
};
