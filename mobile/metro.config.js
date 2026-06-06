const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const projectRoot = __dirname;
const config = getDefaultConfig(projectRoot);

// On Windows, Metro's FallbackWatcher crashes when it tries to watch temp
// directories under node_modules that disappear mid-scan (e.g. .expo-av-*,
// .expo-modules-autolinking-*). Block all dot-prefixed node_modules subdirs.
config.resolver = config.resolver ?? {};
config.resolver.blockList = [
  ...(Array.isArray(config.resolver.blockList) ? config.resolver.blockList : []),
  /node_modules[/\\]\.[^/\\]+[/\\].*/,
];

module.exports = withNativeWind(config, { input: './global.css' });
