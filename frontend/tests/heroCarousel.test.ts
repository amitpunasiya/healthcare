import assert from 'node:assert/strict';
import {
  buildInfiniteTrackSlides,
  getActiveSlideIndex,
  getNextTrackIndex,
} from '../src/utils/heroCarousel';

const slides = ['physio', 'ot', 'lab', 'elder'];

// 1. Track appends clone of first slide at end for continuous forward scrolling
assert.deepEqual(buildInfiniteTrackSlides(slides), ['physio', 'ot', 'lab', 'elder', 'physio']);
assert.deepEqual(buildInfiniteTrackSlides(['only-one']), ['only-one']);
assert.deepEqual(buildInfiniteTrackSlides([]), []);

// 2. Active dot index maps trailing clone index cleanly back to slide 0
assert.equal(getActiveSlideIndex(0, 4), 0);
assert.equal(getActiveSlideIndex(3, 4), 3);
assert.equal(getActiveSlideIndex(4, 4), 0);
assert.equal(getActiveSlideIndex(0, 0), 0);

// 3. Sequential advance moves 0 -> 1 -> 2 -> 3 -> 4 (clone) and resets cleanly
assert.equal(getNextTrackIndex(0, 4), 1);
assert.equal(getNextTrackIndex(1, 4), 2);
assert.equal(getNextTrackIndex(2, 4), 3);
assert.equal(getNextTrackIndex(3, 4), 4);
assert.equal(getNextTrackIndex(4, 4), 0);
assert.equal(getNextTrackIndex(0, 1), 0);

console.log('✓ PASS: frontend heroCarousel infinite scroll helper tests');
