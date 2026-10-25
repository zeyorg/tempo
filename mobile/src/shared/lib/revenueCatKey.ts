// Test Store keys start with "test_". A release build must never use one.
export function isBlockedTestKey(apiKey: string, isDevBuild: boolean): boolean {
  return apiKey.startsWith('test_') && !isDevBuild;
}
