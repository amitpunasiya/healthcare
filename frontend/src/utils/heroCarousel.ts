export interface HeroSlide {
  id: string;
  src: string;
  alt: string;
  label: string;
}

export const HERO_CAROUSEL_INTERVAL_MS = 4500;
export const HERO_CAROUSEL_TRANSITION_MS = 700;

/** Maps a virtual track index (including the trailing clone slide) to its 0-based slide index. */
export function getActiveSlideIndex(trackIndex: number, slideCount: number): number {
  if (slideCount <= 0) {
    return 0;
  }
  return ((trackIndex % slideCount) + slideCount) % slideCount;
}

/** Computes the next forward track index; the caller snaps index === slideCount back to 0 after transition. */
export function getNextTrackIndex(currentTrackIndex: number, slideCount: number): number {
  if (slideCount <= 1) {
    return 0;
  }
  if (currentTrackIndex < 0 || currentTrackIndex >= slideCount) {
    return 0;
  }
  return currentTrackIndex + 1;
}

/** Appends a copy of the first slide so leftward track translation loops seamlessly forward. */
export function buildInfiniteTrackSlides<T>(slides: readonly T[]): T[] {
  if (slides.length <= 1) {
    return [...slides];
  }
  return [...slides, slides[0]];
}
