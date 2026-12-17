import { deepStrictEqual, equal } from 'node:assert';
import { test } from 'node:test';
import { gradeStroke, SAMPLES, type Point, type Stroke } from '../web/src/strokes.ts';

function trace(point: (t: number, i: number) => Point): Stroke {
  return Array.from({ length: SAMPLES }, (_, i) => point(i / (SAMPLES - 1), i));
}

function line([x, y]: Point, [endX, endY]: Point) {
  return trace(t => [x + (endX - x) * t, y + (endY - y) * t]);
}

const target = line([10, 50], [90, 50]);
const arc = (height: number) => trace(t => [10 + 80 * t, 50 + height * Math.sin(Math.PI * t)]);
const verdict = (path: Stroke, drawn: Stroke, placement = 50, shape = 85) =>
  gradeStroke([path], 0, drawn, placement, shape).verdict;

test('a closer parallel stroke takes precedence even within tolerance', () => {
  const paths = [line([10, 40], [90, 40]), line([10, 45], [90, 45])];
  equal(verdict(paths[0], paths[1]), 'accepted');
  equal(gradeStroke(paths, 0, paths[1], 50, 85).verdict, 'order');
  equal(gradeStroke(paths, 1, paths[1], 50, 85).verdict, 'accepted');
});

test('a line across the next stroke that fits another stroke is out of order', () => {
  // As in 子, the hook ends left of the vertical's start, so a horizontal drawn left to right counts as reversed.
  const hook = trace((_, i) => i < 26 ? [56, 38 + 2 * i] : [56 - 2 * (i - 25), 88]);
  const horizontal = line([12, 52], [96, 46]);
  equal(gradeStroke([hook, horizontal], 0, horizontal, 50, 85).verdict, 'order');
  equal(gradeStroke([hook, horizontal], 0, hook.toReversed(), 50, 85).verdict, 'direction');
});

test('a line that fits another stroke is out of order whatever its length against the next stroke', () => {
  // Lines of 30 and 34 against 80 lie each side of the length limit 0.4, and 80 and 56 against 30 each side of 1.9.
  const long = line([54, 12], [54, 92]);
  const short = line([30, 50], [30, 80]);
  const fits = (paths: Stroke[]) => gradeStroke(paths, 0, paths[1], 50, 85).verdict;
  equal(fits([long, short]), 'order');
  equal(fits([long, line([30, 50], [30, 84])]), 'order');
  equal(fits([short, long]), 'order');
  equal(fits([short, line([54, 30], [54, 86])]), 'order');
  equal(gradeStroke([long, short], 0, line([80, 50], [80, 80]), 50, 85).verdict, 'shape');
});

test('scores stay constant as the inclusive passing threshold changes', () => {
  const grade = (y: number, minimum: number) =>
    gradeStroke([target], 0, line([10, y], [90, y]), minimum, 100);
  deepStrictEqual(grade(50, 100), { verdict: 'accepted', placement: 100, shape: 100 });
  deepStrictEqual(grade(66, 70), { verdict: 'accepted', placement: 70, shape: 100 });
  deepStrictEqual(grade(66, 71), { verdict: 'placement', placement: 70, shape: 100 });
  equal(grade(100, 1).placement, 0);
  deepStrictEqual(gradeStroke([target], 0, target.toReversed(), 0, 0),
    { verdict: 'direction', placement: 0, shape: 0 });
});

test('a folded stroke like the first in 桑 still has a direction', () => {
  const path = trace(t => [40 + 80 * Math.min(t, 1 - t), 15 + 14 * t]);
  const shifted = path.map(([x, y]): Point => [x + 2, y - 3]);
  equal(verdict(path, shifted), 'accepted');
  deepStrictEqual(gradeStroke([path], 0, shifted.toReversed(), 0, 0),
    { verdict: 'direction', placement: 0, shape: 0 });
});

test('placement and shape can be tuned independently', () => {
  const displaced = line([24, 65], [83, 65]);
  equal(verdict(target, displaced), 'accepted');
  equal(verdict(target, displaced, 70, 50), 'placement');
  equal(verdict(target, displaced, 85, 50), 'placement');
  equal(verdict(target, arc(15)), 'shape');
  equal(verdict(target, arc(15), 85, 50), 'accepted');
  equal(verdict(target, line([75, 51], [15, 51]), 50, 50), 'direction');
});

test('bends survive translation and uniform scaling', () => {
  const hook = trace((_, i) => i < 24 ? [45, 17 + 2 * i] : [45 + 2 * (i - 23), 63]);
  const shifted = hook.map(([x, y]): Point => [x * 0.85 + 18, y * 0.85 + 10]);
  equal(verdict(hook, shifted), 'accepted');
  equal(verdict(hook, line(shifted[0], shifted[SAMPLES - 1])), 'shape');
});

test('accepts hand variation and rejects reversal, displacement and taps', () => {
  const path = line([20, 40], [90, 40]);
  equal(verdict(path, line([21, 44], [88, 42])), 'accepted');
  equal(verdict(path, path.toReversed()), 'direction');
  equal(verdict(path, line([20, 65], [90, 65])), 'placement');
  equal(verdict(path, line([20, 40], [20, 40])), 'shape');
});

test('checks small stroke direction and interior shape', () => {
  const dot = line([45, 45], [50, 50]);
  equal(verdict(dot, dot.toReversed()), 'direction');
  equal(verdict(target, arc(25)), 'shape');
});
