import { nextPlacementClip, placementClips } from './sound-cues.js';

const cues = {
  select: 'wood-click-soft',
  erase: 'wood-dry',
  next: 'three-notes-low',
  win: 'resolve',
  wrong: 'wrong',
};
const clipUrl = id => new URL('./sounds/' + id + '.wav', import.meta.url);
const files = new Map();
const buffers = new Map();
let context;
let activeClip;
let activeBuffer;
let previousPlacement;

export function preloadAudio() {
  if (files.size) return;
  for (const id of new Set([...Object.values(cues), ...placementClips])) {
    const clip = new Audio(clipUrl(id));
    clip.preload = 'auto';
    files.set(id, clip);
  }
  const Decoder = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Decoder) return;
  try {
    const decoder = new Decoder(1, 1, 22050);
    for (const id of placementClips) {
      fetch(clipUrl(id)).then(response => {
        if (!response.ok) throw new Error('Audio file unavailable');
        return response.arrayBuffer();
      }).then(bytes => decoder.decodeAudioData(bytes)).then(buffer => buffers.set(id, buffer)).catch(() => {});
    }
  } catch {
    // The media element path is already prepared.
  }
}

export function stopAudio() {
  activeClip?.pause();
  activeClip = null;
  if (activeBuffer) {
    activeBuffer.stop();
    activeBuffer = null;
  }
}

export async function playAudio(cue) {
  preloadAudio();
  stopAudio();
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (AudioEngine && (!context || context.state === 'closed')) {
      context = new AudioEngine({ latencyHint: 'interactive' });
    }
    if (context && context.state !== 'running') context.resume().catch(() => {});
  } catch {
    // Continue with a playable media element.
  }

  const placement = cue === 'place' || cue === 'note';
  const id = placement ? nextPlacementClip(previousPlacement) : (cues[cue] ?? cues.select);
  if (placement) previousPlacement = id;

  const buffer = buffers.get(id);
  if (buffer && context?.state === 'running') {
    try {
      const node = context.createBufferSource();
      node.buffer = buffer;
      node.connect(context.destination);
      node.onended = () => {
        node.disconnect();
        if (activeBuffer === node) activeBuffer = null;
      };
      node.start();
      activeBuffer = node;
      return;
    } catch {
      // Fall back to the media element if the context was interrupted.
    }
  }

  const clip = files.get(id);
  if (clip.currentTime !== 0) clip.currentTime = 0;
  activeClip = clip;
  await clip.play();
}

export const nativeSwitches = typeof navigator !== 'undefined' &&
  typeof navigator.vibrate !== 'function' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1));
