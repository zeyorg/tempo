import { Platform } from 'react-native';

const ASSET_MAP = {
  repComplete: require('../../../assets/sounds/complete.mp3'),
  targetReached: require('../../../assets/sounds/target.mp3'),
  // Swap this require to point at a different file to change only the
  // recovery-reset completion chime -- it's a separate key so it never
  // drags repComplete/targetReached along with it.
  recoveryComplete: require('../../../assets/sounds/complete.mp3'),
  levelUp: require('../../../assets/sounds/level up.mp3'),
} as const;

// expo-audio loaded dynamically to keep the web bundle clean
let cachedModule: any = null;
let modulePromise: Promise<any | null> | null = null;
const cachedPlayers: Partial<Record<keyof typeof ASSET_MAP, any>> = {};

async function getExpoAudio() {
  if (cachedModule !== null) return cachedModule || null;
  if (modulePromise) return modulePromise;

  const pending = (async () => {
    try {
      const module = await import('expo-audio');
      try {
        // Without this, iOS mutes all app audio whenever the hardware ringer
        // switch is set to silent -- haptics still fire (they ignore the ringer
        // switch) so playback looked entirely broken with no error anywhere.
        await module.setAudioModeAsync({ playsInSilentMode: true });
      } catch {
        // Config-only failure -- the module itself loaded fine, so sound should
        // still play (just possibly muted by the ringer switch) rather than
        // being disabled outright.
      }
      cachedModule = module;
      return module;
    } catch {
      // Leave the cache empty so a later user action can retry a transient
      // module-load failure.
      cachedModule = null;
      return null;
    } finally {
      modulePromise = null;
    }
  })();
  modulePromise = pending;
  return pending;
}

function getPlayer(key: keyof typeof ASSET_MAP, expoAudio: any) {
  if (!cachedPlayers[key]) {
    const player = expoAudio.createAudioPlayer(ASSET_MAP[key]);
    player.volume = 0.7;
    cachedPlayers[key] = player;
  }
  return cachedPlayers[key];
}

export async function playSound(key: keyof typeof ASSET_MAP, enabled: boolean) {
  if (!enabled || Platform.OS === 'web') return;
  try {
    const expoAudio = await getExpoAudio();
    if (!expoAudio) return;
    const player = getPlayer(key, expoAudio);
    await player.seekTo(0);
    player.play();
  } catch {
    // Sound is enhancement only — silent failure is fine
  }
}

// Warms the module import + creates the player ahead of time, so the later
// playSound() call for a time-critical moment (e.g. timer hitting zero) is a
// synchronous seekTo+play instead of paying for the async expo-audio import
// and player construction right when it matters.
export async function preloadSound(key: keyof typeof ASSET_MAP) {
  if (Platform.OS === 'web') return;
  try {
    const expoAudio = await getExpoAudio();
    if (!expoAudio) return;
    getPlayer(key, expoAudio);
  } catch {
    // Best-effort warmup only — playSound still works (just cold) if this fails
  }
}
