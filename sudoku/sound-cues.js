export const placementClips = ['rounded-low', 'rounded-soft', 'rounded-warm'];

export function nextPlacementClip(previous) {
  const choices = placementClips.filter(clip => clip !== previous);
  return choices[Math.floor(Math.random() * choices.length)];
}
