import assert from 'assert';

declare function test(name: string, fn: () => void | Promise<void>): void;

const Module = require('module') as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};
const originalLoad = Module._load;
const originalMp3Loader = require.extensions['.mp3'];

let importFailuresRemaining = 0;
let audioModeCalls = 0;
let playerSequence = 0;
let deferSeek = false;
let resolveSeek: (() => void) | null = null;
const events: string[] = [];

const audioModule = {
  setAudioModeAsync: async () => {
    audioModeCalls += 1;
  },
  createAudioPlayer: () => {
    const id = ++playerSequence;
    return {
      volume: 1,
      seekTo: async () => {
        events.push(`seek:${id}`);
        if (deferSeek) {
          await new Promise<void>(resolve => {
            resolveSeek = resolve;
          });
        }
      },
      play: () => {
        events.push(`play:${id}`);
      },
    };
  },
};

function installAudioMock() {
  Module._load = function load(request, parent, isMain) {
    if (request === 'expo-audio') {
      if (importFailuresRemaining > 0) {
        importFailuresRemaining -= 1;
        throw new Error('temporary audio import failure');
      }
      return audioModule;
    }
    return originalLoad(request, parent, isMain);
  };
  require.extensions['.mp3'] = (module: { exports: unknown }, filename: string) => {
    module.exports = filename;
  };
}

function restoreAudioMock() {
  Module._load = originalLoad;
  if (originalMp3Loader) {
    require.extensions['.mp3'] = originalMp3Loader;
  } else {
    delete require.extensions['.mp3'];
  }
}

function loadSounds() {
  const modulePath = require.resolve('../src/shared/lib/sounds');
  delete require.cache[modulePath];
  return require(modulePath) as typeof import('../src/shared/lib/sounds');
}

function resetAudioFakes() {
  importFailuresRemaining = 0;
  audioModeCalls = 0;
  playerSequence = 0;
  deferSeek = false;
  resolveSeek = null;
  events.length = 0;
}

test('sound loading retries after a transient expo-audio import failure', async () => {
  resetAudioFakes();
  installAudioMock();
  try {
    importFailuresRemaining = 1;
    const sounds = loadSounds();

    await sounds.playSound('targetReached', true);
    assert.deepStrictEqual(events, []);

    await sounds.playSound('targetReached', true);
    assert.strictEqual(audioModeCalls, 1);
    assert.deepStrictEqual(events, ['seek:1', 'play:1']);
  } finally {
    restoreAudioMock();
  }
});

test('concurrent sound callers share one audio initialization', async () => {
  resetAudioFakes();
  installAudioMock();
  try {
    const sounds = loadSounds();

    await Promise.all([
      sounds.preloadSound('repComplete'),
      sounds.playSound('targetReached', true),
    ]);

    assert.strictEqual(audioModeCalls, 1);
    assert.deepStrictEqual(events, ['seek:2', 'play:2']);
  } finally {
    restoreAudioMock();
  }
});

test('sound playback waits for seekTo before calling play', async () => {
  resetAudioFakes();
  installAudioMock();
  try {
    const sounds = loadSounds();
    await sounds.preloadSound('targetReached');

    deferSeek = true;
    const pendingPlay = sounds.playSound('targetReached', true);
    await new Promise<void>(resolve => setImmediate(resolve));

    assert.deepStrictEqual(events, ['seek:1']);
    assert.ok(resolveSeek);
    resolveSeek();
    await pendingPlay;
    assert.deepStrictEqual(events, ['seek:1', 'play:1']);
  } finally {
    restoreAudioMock();
  }
});
