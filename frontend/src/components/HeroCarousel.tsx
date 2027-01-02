import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import physiotherapyHero from '../assets/hero/physiotherapy.jpg';
import occupationalTherapyHero from '../assets/hero/occupational-therapy.jpg';
import labCollectionHero from '../assets/hero/lab-collection.jpg';
import elderCareHero from '../assets/hero/elder-care.jpg';
import {
  buildInfiniteTrackSlides,
  getActiveSlideIndex,
  getNextTrackIndex,
  HERO_CAROUSEL_INTERVAL_MS,
  HERO_CAROUSEL_TRANSITION_MS,
  HeroSlide,
} from '../utils/heroCarousel';

export const HOME_HERO_SLIDES: readonly HeroSlide[] = [
  {
    id: 'physiotherapy',
    src: physiotherapyHero,
    alt: 'Physiotherapist guiding home leg mobility therapy',
    label: 'Physiotherapy',
  },
  {
    id: 'occupational-therapy',
    src: occupationalTherapyHero,
    alt: 'Occupational therapist assisting a child with home therapy',
    label: 'Occupational Therapy',
  },
  {
    id: 'laboratory-test',
    src: labCollectionHero,
    alt: 'Phlebotomist collecting a blood sample at home',
    label: 'Laboratory Test',
  },
  {
    id: 'elder-care',
    src: elderCareHero,
    alt: 'Home care nurse checking blood pressure for a senior patient',
    label: 'Elder Care',
  },
];

export interface HeroCarouselController {
  trackSlides: HeroSlide[];
  trackIndex: number;
  activeSlideIndex: number;
  activeSlide: HeroSlide;
  isTransitioning: boolean;
  prefersReducedMotion: boolean;
  trackRef: React.RefObject<HTMLDivElement>;
  goToSlide: (index: number) => void;
  handleTrackTransitionEnd: (event: React.TransitionEvent<HTMLDivElement>) => void;
  pause: () => void;
  resume: () => void;
}

/**
 * Manages a seamless forward-only infinite hero slide track with periodic auto-advance
 * and automatic pausing when the user hovers controls, switches tabs, or prefers reduced motion.
 */
export function useInfiniteHeroCarousel(
  slides: readonly HeroSlide[] = HOME_HERO_SLIDES,
  intervalMs: number = HERO_CAROUSEL_INTERVAL_MS,
  transitionMs: number = HERO_CAROUSEL_TRANSITION_MS
): HeroCarouselController {
  const slideCount = slides.length;
  const trackSlides = useMemo(() => buildInfiniteTrackSlides(slides), [slides]);
  const [trackIndex, setTrackIndex] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [visibilityTick, setVisibilityTick] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setPrefersReducedMotion(mediaQuery.matches);
    handleChange();
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }
    const handleVisibility = () => {
      if (!document.hidden) {
        setVisibilityTick((tick) => tick + 1);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const snapCloneToStart = useCallback(() => {
    if (trackIndex >= slideCount && slideCount > 1) {
      setIsTransitioning(false);
      setTrackIndex(0);
    }
  }, [trackIndex, slideCount]);

  useEffect(() => {
    if (slideCount <= 1 || isPaused || prefersReducedMotion) {
      return;
    }
    if (trackIndex >= slideCount) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }
      setIsTransitioning(true);
      setTrackIndex((prev) => getNextTrackIndex(prev, slideCount));
    }, intervalMs);

    return () => window.clearTimeout(timer);
  }, [slideCount, trackIndex, isPaused, prefersReducedMotion, intervalMs, visibilityTick]);

  // Ensure the clone index resets cleanly even if transitionend is skipped by a backgrounded tab.
  useEffect(() => {
    if (trackIndex < slideCount || slideCount <= 1) {
      return;
    }
    const fallbackTimer = window.setTimeout(snapCloneToStart, transitionMs + 80);
    return () => window.clearTimeout(fallbackTimer);
  }, [trackIndex, slideCount, transitionMs, snapCloneToStart]);

  const handleTrackTransitionEnd = useCallback(
    (event: React.TransitionEvent<HTMLDivElement>) => {
      if (event.target !== trackRef.current || event.propertyName !== 'transform') {
        return;
      }
      snapCloneToStart();
    },
    [snapCloneToStart]
  );

  const goToSlide = useCallback(
    (index: number) => {
      if (slideCount <= 0) {
        return;
      }
      const normalized = ((index % slideCount) + slideCount) % slideCount;
      setIsTransitioning(!prefersReducedMotion);
      setTrackIndex(normalized);
    },
    [slideCount, prefersReducedMotion]
  );

  const pause = useCallback(() => setIsPaused(true), []);
  const resume = useCallback(() => setIsPaused(false), []);

  const activeSlideIndex = getActiveSlideIndex(trackIndex, slideCount);
  const activeSlide = slides[activeSlideIndex] || slides[0];

  return {
    trackSlides,
    trackIndex,
    activeSlideIndex,
    activeSlide,
    isTransitioning,
    prefersReducedMotion,
    trackRef,
    goToSlide,
    handleTrackTransitionEnd,
    pause,
    resume,
  };
}

interface HeroCarouselBackdropProps {
  controller: HeroCarouselController;
  transitionMs?: number;
}

export const HeroCarouselBackdrop: React.FC<HeroCarouselBackdropProps> = ({
  controller,
  transitionMs = HERO_CAROUSEL_TRANSITION_MS,
}) => {
  const { trackSlides, trackIndex, isTransitioning, prefersReducedMotion, trackRef, handleTrackTransitionEnd } =
    controller;
  const shouldAnimate = isTransitioning && !prefersReducedMotion;

  return (
    <div
      className="vit-hero-carousel"
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, zIndex: 0, overflow: 'hidden', pointerEvents: 'none' }}
    >
      <div
        ref={trackRef}
        className="vit-hero-carousel__track"
        onTransitionEnd={handleTrackTransitionEnd}
        style={{
          display: 'flex',
          width: '100%',
          height: '100%',
          transform: `translate3d(-${trackIndex * 100}%, 0, 0)`,
          transition: shouldAnimate ? `transform ${transitionMs}ms ease-in-out` : 'none',
        }}
      >
        {trackSlides.map((slide, idx) => (
          <div
            key={`${slide.id}-${idx}`}
            className="vit-hero-carousel__slide"
            style={{ position: 'relative', flex: '0 0 100%', width: '100%', height: '100%', overflow: 'hidden' }}
          >
            <img
              src={slide.src}
              alt=""
              loading={idx === 0 ? 'eager' : 'lazy'}
              decoding="async"
              className="vit-hero-carousel__img"
            />
          </div>
        ))}
      </div>
      <div className="vit-hero-carousel__scrim" style={{ position: 'absolute', inset: 0, zIndex: 1 }} />
    </div>
  );
};

interface HeroCarouselCaptionProps {
  controller: HeroCarouselController;
}

export const HeroCarouselCaption: React.FC<HeroCarouselCaptionProps> = ({ controller }) => {
  return (
    <div className="vit-hero-carousel__controls">
      <span className="vit-hero-carousel__caption" aria-live="off">
        {controller.activeSlide.label}
      </span>
    </div>
  );
};

interface HeroCarouselControlsProps {
  slides: readonly HeroSlide[];
  controller: HeroCarouselController;
}

export const HeroCarouselDots: React.FC<HeroCarouselControlsProps> = ({ slides, controller }) => {
  const { activeSlideIndex, goToSlide, pause, resume } = controller;

  return (
    <div
      className="vit-hero-carousel__dots"
      role="group"
      aria-label="Hero showcase slides"
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={resume}
    >
      {slides.map((slide, idx) => {
        const isActive = idx === activeSlideIndex;
        return (
          <button
            key={slide.id}
            type="button"
            className="vit-hero-carousel__dot-btn"
            aria-label={`Show ${slide.label} slide`}
            aria-pressed={isActive}
            title={slide.label}
            onClick={() => goToSlide(idx)}
          >
            <span className="vit-hero-carousel__dot" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
};

export const HeroCarouselControls: React.FC<HeroCarouselControlsProps> = ({ slides, controller }) => (
  <>
    <HeroCarouselCaption controller={controller} />
    <HeroCarouselDots slides={slides} controller={controller} />
  </>
);
