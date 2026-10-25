const configModule = require('./playwright.config.ts');
const config = configModule.default ?? configModule;
const configPath = require.resolve('./playwright.config.ts');

test('Playwright Expo server disables dotenv auto-loading', () => {
  assert.strictEqual(config.webServer.env.EXPO_NO_DOTENV, '1');
  assert.strictEqual(config.webServer.env.EXPO_PUBLIC_BETA_PREMIUM_UNLOCK, 'true');
});

test('Playwright Expo server clears inherited EXPO_PUBLIC values', () => {
  const canaryName = 'EXPO_PUBLIC_PLAYWRIGHT_CONFIG_TEST_CANARY';
  const previousValue = process.env[canaryName];
  const cachedConfig = require.cache[configPath];
  process.env[canaryName] = 'synthetic-test-canary';
  delete require.cache[configPath];

  try {
    const reloadedModule = require(configPath);
    const reloadedConfig = reloadedModule.default ?? reloadedModule;
    assert.strictEqual(reloadedConfig.webServer.env[canaryName], '');
    assert.strictEqual(reloadedConfig.webServer.env.EXPO_NO_DOTENV, '1');
    assert.strictEqual(reloadedConfig.webServer.env.EXPO_PUBLIC_BETA_PREMIUM_UNLOCK, 'true');
  } finally {
    if (previousValue === undefined) delete process.env[canaryName];
    else process.env[canaryName] = previousValue;
    delete require.cache[configPath];
    if (cachedConfig) require.cache[configPath] = cachedConfig;
  }
});
