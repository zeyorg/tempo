import { Platform } from 'react-native';

type SoundKey = 'repComplete';

let cachedAv: any = null;
let cachedSounds: Partial<Record<SoundKey, any>> = {};

async function getAv() {
  if (cachedAv !== null) return cachedAv || null;
  try {
    // expo-av is optional; loaded dynamically so the module is not required at build time.
    cachedAv = await (Function('return import("expo-av")') as () => Promise<any>)();
  } catch {
    cachedAv = false;
  }
  return cachedAv || null;
}

const ASSET_MAP: Record<SoundKey, any> = {
  repComplete: require('../../../assets/sounds/rep-complete.mp3'),
};

async function loadSound(key: SoundKey) {
  if (cachedSounds[key]) return cachedSounds[key];
  const av = await getAv();
  if (!av) return null;
  try {
    const { sound } = await av.Audio.Sound.createAsync(ASSET_MAP[key], { volume: 0.7 });
    cachedSounds[key] = sound;
    return sound;
  } catch {
    return null;
  }
}

export async function playSound(key: SoundKey, enabled: boolean) {
  if (!enabled) return;
  if (Platform.OS === 'web') {
    // Web playback is best-effort; expo-av may not load. Skip silently.
    return;
  }
  try {
    const sound = await loadSound(key);
    if (!sound) return;
    await sound.replayAsync();
  } catch {
    // Silent failure
  }
}
