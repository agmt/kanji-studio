import { useRef, useState, type PointerEvent } from 'react';
import { ArrowRight, Eye, PencilLine } from 'lucide-react';
import type { Kanji, Settings } from './model';
import { useDetail } from './KanjiEntry';
import { gradeStroke, SAMPLES, type Grade, type Point, type Stroke } from './strokes';

// Milliseconds. A kanji with many strokes still appears within ANSWER_TIME.
const HINT_TIME = 600;
const ANSWER_STROKE_TIME = 150;
const ANSWER_TIME = 1200;

// A stroke in the wrong order or direction gets zero scores that were never measured.
const scoredVerdicts: Grade['verdict'][] = ['accepted', 'placement', 'shape'];

function sample(points: Point[]): Stroke {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(
      lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
    );
  }
  const total = lengths[lengths.length - 1];
  let j = 1;
  return Array.from({ length: SAMPLES }, (_, i) => {
    const t = (i * total) / (SAMPLES - 1);
    while (j < lengths.length - 1 && lengths[j] < t) j++;
    const f = (t - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1);
    return [
      Math.fround(points[j - 1][0] + f * (points[j][0] - points[j - 1][0])),
      Math.fround(points[j - 1][1] + f * (points[j][1] - points[j - 1][1])),
    ];
  });
}
function referencePoints(group: SVGGElement): Stroke[] {
  return Array.from(group.querySelectorAll('path'), (path) => {
    const length = path.getTotalLength();
    return Array.from({ length: SAMPLES }, (_, i): Point => {
      const { x, y } = path.getPointAtLength((length * i) / (SAMPLES - 1));
      return [x, y];
    });
  });
}

export function Writing({
  kanji,
  done,
  settings,
  result,
  next,
  last,
}: {
  kanji: Kanji;
  settings: Settings;
  done: (correct: boolean, drawingQuality?: number) => void;
  result: boolean | null;
  next: () => void;
  last: boolean;
}) {
  const detail = useDetail(kanji);
  const [stroke, setStroke] = useState(0);
  const [hint, setHint] = useState(false);
  const [grade, setGrade] = useState<Grade>();
  const [quality, setQuality] = useState<number>();
  const strokeAttempts = useRef<number[]>([]);
  const strokeScores = useRef<number[]>([]);
  const [message, setMessage] = useState('');
  const [line, setLine] = useState('');
  const drawing = useRef<Point[]>([]);
  const active = useRef<number | null>(null);
  const missed = useRef(false);
  const referenceGroup = useRef<SVGGElement>(null);
  const references = useRef<Stroke[] | null>(null);
  function position(e: PointerEvent<SVGSVGElement>): Point {
    const box = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - box.left) * 109) / box.width, ((e.clientY - box.top) * 109) / box.height];
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (active.current !== e.pointerId) return;
    drawing.current.push(position(e));
    setLine(drawing.current.map((p) => p.join(',')).join(' '));
  }
  function cancel() {
    active.current = null;
    drawing.current = [];
    setLine('');
  }
  function finish(e: PointerEvent<SVGSVGElement>) {
    if (active.current !== e.pointerId || !referenceGroup.current || !detail.data)
      return;
    references.current ??= referencePoints(referenceGroup.current);
    const measured = gradeStroke(references.current, stroke, sample([...drawing.current, position(e)]),
      settings.endpointPrecision, settings.formPrecision);
    cancel();
    setGrade(measured);
    strokeAttempts.current.push((measured.placement + measured.shape) / 2);
    const { verdict } = measured;
    if (verdict !== 'accepted') {
      missed.current = true;
      const feedback = {
        placement: 'Check where it starts and ends.',
        shape: 'Check the line, bends, and hooks.',
        direction: 'Draw it in the other direction.',
        order: 'That line fits a different stroke in this kanji.',
      };
      setMessage('Try that stroke again. ' + feedback[verdict]);
      return;
    }
    // Each stroke has equal weight, including those the learner had to retry.
    const attempts = strokeAttempts.current;
    strokeScores.current.push(attempts.reduce((sum, points) => sum + points, 0) / attempts.length);
    strokeAttempts.current = [];
    if (stroke + 1 === detail.data.paths.length) {
      const scores = strokeScores.current;
      const points = Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
      setQuality(points);
      done(!missed.current, points);
      return;
    }
    setStroke(stroke + 1);
    setHint(false);
    setMessage('Stroke accepted.');
  }
  if (detail.error) return <button onClick={detail.retry}>Retry loading the writing pad</button>;
  if (!detail.data) return <p>Loading writing pad…</p>;
  const { paths } = detail.data;
  const answerShown = result !== null && quality === undefined;
  const answerStrokeTime = Math.min(ANSWER_STROKE_TIME, ANSWER_TIME / (paths.length - stroke));
  function animate(i: number) {
    if (answerShown && i >= stroke)
      return { animationDuration: answerStrokeTime + 'ms', animationDelay: (i - stroke) * answerStrokeTime + 'ms' };
    if (result === null && hint && i === stroke) return { animationDuration: HINT_TIME + 'ms' };
  }
  return (
    <div className="writing-pad">
      <span className="meta">
        {answerShown ? paths.length + ' strokes' : `Stroke ${stroke + 1} of ${paths.length}`}
      </span>
      <svg
        className="pad"
        viewBox="0 0 109 109"
        aria-label="Kanji writing pad"
        onPointerDown={(e) => {
          if (result !== null || active.current !== null || e.button !== 0) return;
          active.current = e.pointerId;
          drawing.current = [position(e)];
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
      >
        <path d="M54.5 0v109M0 54.5h109M0 0l109 109M0 109L109 0" className="gridlines" />
        <g
          ref={referenceGroup}
          fill="none"
          strokeWidth="3.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {paths.map((d, i) => {
            const animation = animate(i);
            return (
              <path
                d={d}
                key={i}
                pathLength={1}
                className={animation && 'stroke-drawn'}
                style={animation}
                stroke={
                  result !== null || i < stroke
                    ? '#344258'
                    : i === stroke && hint
                      ? '#aebac5'
                      : 'transparent'
                }
              />
            );
          })}
          <polyline points={line} stroke="#bf4b35" />
        </g>
      </svg>
      <p role="status">
        {result === null
          ? message || 'Draw with your finger, stylus, or mouse.'
          : result
            ? 'Correct'
            : answerShown
              ? 'Review this card'
              : 'Completed with practice'}
        <span className="drawing-scores">
          {quality !== undefined
            ? <strong>Drawing quality {quality}%</strong>
            : grade && !answerShown && scoredVerdicts.includes(grade.verdict) &&
              <>Placement {grade.placement}% · Shape {grade.shape}%</>}
        </span>
      </p>
      {result !== null ? (
        <button className="primary writing-action" onClick={next}>
          {last ? 'Finish session' : 'Next'} <ArrowRight size={16} />
        </button>
      ) : (
        <div className="writing-actions">
          <button
            className="secondary writing-action"
            onClick={() => {
              setHint(true);
              missed.current = true;
            }}
            disabled={hint}
          >
            <Eye size={16} /> Show next stroke
          </button>
          <button
            className="secondary writing-action"
            onClick={() => {
              cancel();
              done(false);
            }}
          >
            <PencilLine size={16} /> Show answer
          </button>
        </div>
      )}
    </div>
  );
}
