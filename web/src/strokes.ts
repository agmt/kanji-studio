// Each trace contains equally spaced samples in the 109 × 109 KanjiVG square.
export const SAMPLES = 32;
export type Point = [number, number];
export type Stroke = Point[];
export type Grade = {
  verdict: 'accepted' | 'placement' | 'shape' | 'direction' | 'order';
  placement: number;
  shape: number;
};

const last = SAMPLES - 1;
// Preserve single-precision arithmetic at scoring boundaries for existing thresholds.
const f = Math.fround;
const square = (value: number) => f(value * value);
const normSquared = (x: number, y: number) => f(square(x) + square(y));
const distance = (a: Point, b: Point) => f(Math.sqrt(normSquared(f(a[0] - b[0]), f(a[1] - b[1]))));

function lengthOf(path: Stroke) {
  let length = 0;
  for (let i = 1; i < path.length; i++) length = f(length + distance(path[i - 1], path[i]));
  return length;
}

function centroid(path: Stroke): Point {
  let x = 0, y = 0;
  for (const point of path) {
    x = f(x + point[0]);
    y = f(y + point[1]);
  }
  return [x / SAMPLES, y / SAMPLES];
}

// Interpolate between the calibrated strict, standard and relaxed error limits.
function quality(error: number, strict: number, standard: number, relaxed: number) {
  let previous = 0, score = 100;
  for (const [limit, points] of [[f(strict), 85], [f(standard), 70], [f(relaxed), 50], [f(2 * relaxed), 0]]) {
    if (error <= limit) {
      const fraction = f(f(error - previous) / f(limit - previous));
      return Math.round(f(score + f(fraction * (points - score))));
    }
    previous = limit;
    score = points;
  }
  return 0;
}

function reversed(model: Stroke, drawn: Stroke, length: number) {
  function direction(i: number) {
    const j = last - i;
    const x = f(model[j][0] - model[i][0]) * f(drawn[j][0] - drawn[i][0]);
    const y = f(model[j][1] - model[i][1]) * f(drawn[j][1] - drawn[i][1]);
    return f(f(x) + f(y));
  }
  if (distance(model[0], model[last]) >= f(f(0.3) * length)) return direction(0) <= 0;
  // Folded strokes end close to their start. Compare the whole path forward and backward.
  let sum = 0;
  for (let i = 0; i < SAMPLES / 2; i++) sum = f(sum + direction(i));
  return sum < 0;
}

function normalized(value: number, center: number, length: number) {
  return f(f(value - center) / length);
}

function assessPath(model: Stroke, drawn: Stroke, drawnLength: number) {
  const length = lengthOf(model);
  const ratio = f(drawnLength / length);
  if (!(ratio >= f(0.4) && ratio <= f(1.9))) return 'shape';
  if (reversed(model, drawn, length)) return 'direction';

  const start = distance(model[0], drawn[0]);
  const end = distance(model[last], drawn[last]);
  const a = centroid(model), b = centroid(drawn);
  // Normalize translation and scale while preserving orientation, bends and hooks.
  const residual: Stroke = [];
  const span = 4;
  let sum = 0, movement = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const x = f(normalized(model[i][0], a[0], length) - normalized(drawn[i][0], b[0], drawnLength));
    const y = f(normalized(model[i][1], a[1], length) - normalized(drawn[i][1], b[1], drawnLength));
    residual.push([x, y]);
    sum = f(sum + normSquared(x, y));
    if (i >= span) movement = f(movement + square(distance(residual[i - span], residual[i])));
  }
  const rms = f(Math.sqrt(sum / SAMPLES));
  const local = f(f(Math.sqrt(f(movement / (SAMPLES - span)))) * last) / span;
  const limit = (factor: number, min: number, max: number) =>
    Math.max(min, Math.min(max, f(length * f(factor))));
  return {
    placement: quality(Math.max(start, end), limit(0.18, 3, 8), limit(0.32, 8, 16), limit(0.48, 15, 24)),
    shape: Math.min(quality(rms, 0.050, 0.075, 0.105), quality(local, 0.32, 0.43, 0.60)),
    distance: f(f(start + end) / 2 + f(rms * length)),
  };
}

export function gradeStroke(paths: Stroke[], next: number, drawn: Stroke, placement: number, shape: number): Grade {
  const zero = { placement: 0, shape: 0 };
  if (!paths[next]) return { ...zero, verdict: 'order' };
  if (drawn.length !== SAMPLES) return { ...zero, verdict: 'shape' };
  const length = lengthOf(drawn);
  const match = assessPath(paths[next], drawn, length);
  // The order check is independent of the learner's minimum scores.
  // It comes first: another stroke can be much shorter or longer than the next, or cross it and read as reversed.
  for (const [i, path] of paths.entries()) {
    if (i === next) continue;
    const other = assessPath(path, drawn, length);
    if (typeof other !== 'string' && other.placement >= 50 && other.shape >= 50 &&
        (typeof match === 'string' || f(other.distance + 0.75) < f(match.distance * f(0.8))))
      return { ...zero, verdict: 'order' };
  }
  if (typeof match === 'string') return { ...zero, verdict: match };
  return {
    verdict: match.placement < placement ? 'placement' : match.shape < shape ? 'shape' : 'accepted',
    placement: match.placement,
    shape: match.shape,
  };
}
