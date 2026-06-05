import { Platform } from 'react-native';

type SoundKey = 'repComplete';

const ASSET_MAP: Record<SoundKey, any> = {
  repComplete: require('../../../assets/sounds/rep-complete.mp3'),
};

// expo-audio loaded dynamically to keep the web bundle clean
let cachedModule: any = null;
const cachedPlayers: Partial<Record<SoundKey, any>> = {};

async function getExpoAudio() {
  if (cachedModule !== null) return cachedModule || null;
  try {
    cachedModule = await (Function('return import("expo-audio")') as () => Promise<any>)();
  } catch {
    cachedModule = false;
  }
  return cachedModule || null;
}

function getPlayer(key: SoundKey, expoAudio: any) {
  if (!cachedPlayers[key]) {
    const player = expoAudio.createAudioPlayer(ASSET_MAP[key]);
    player.volume = 0.7;
    cachedPlayers[key] = player;
  }
  return cachedPlayers[key];
}

export async function playSound(key: SoundKey, enabled: boolean) {
  if (!enabled || Platform.OS === 'web') return;
  try {
    const expoAudio = await getExpoAudio();
    if (!expoAudio) return;
    const player = getPlayer(key, expoAudio);
    player.seekTo(0);
    player.play();
  } catch {
    // Sound is enhancement only — silent failure is fine
  }
}
