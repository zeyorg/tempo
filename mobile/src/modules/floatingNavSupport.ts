export function shouldUseFloatingNav(platform: string, nativeModuleSupported: boolean): boolean {
  return platform === 'ios' && nativeModuleSupported;
}
