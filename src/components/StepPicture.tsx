/** One picture per step of the method, with a crate standing for the change. Red fails, teal passes. */
const TEAL = ["#5fe3d2", "#2dd4bf", "#1aa594"] as const;
const RED = ["#ff8a80", "#ff5d52", "#d63d33"] as const;

function Crate({ x, y, size = 24, faces }: { x: number; y: number; size?: number; faces: readonly string[] | null }) {
  const w = size * 0.87;
  const h = size / 2;
  const top = `${x},${y - size} ${x + w},${y - h} ${x},${y} ${x - w},${y - h}`;
  const left = `${x - w},${y - h} ${x},${y} ${x},${y + size} ${x - w},${y + h}`;
  const right = `${x + w},${y - h} ${x},${y} ${x},${y + size} ${x + w},${y + h}`;
  if (faces) return [top, left, right].map((points, i) => <polygon key={points} points={points} fill={faces[i]} />);
  return <g fill="none" stroke="#cfe5e2" strokeWidth="2.5" strokeLinejoin="round" strokeDasharray="6 5">{[top, left, right].map((points) => <polygon key={points} points={points} />)}</g>;
}

const PICTURES = [
  <Crate key="agree" x={48} y={56} size={32} faces={null} />,
  <g key="prove">
    <Crate x={36} y={62} faces={RED} />
    <Crate x={96} y={62} faces={TEAL} />
  </g>,
  <g key="review">
    <Crate x={48} y={56} size={32} faces={TEAL} />
    <g fill="none" stroke="#f3faf9" strokeWidth="5" strokeLinecap="round">
      <circle cx="84" cy="42" r="21" fill="#f3faf9" fillOpacity=".18" />
      <path d="m99 58 17 18" />
    </g>
  </g>,
  <g key="gate">
    <Crate x={92} y={62} faces={TEAL} />
    <path d="M22 86V34" stroke="#f3faf9" strokeWidth="9" strokeLinecap="round" />
    <path d="M24 38 74 8" stroke="#f3faf9" strokeWidth="7" strokeLinecap="round" />
    <path d="M36 31 74 8" stroke="#ff5d52" strokeWidth="7" strokeDasharray="9 10" />
  </g>,
];

/** Where each picture begins, so that it lines up with the text below it. */
const LEFT = [19, 15, 20, 17.5];

export function StepPicture({ step }: { step: number }) {
  return (
    <svg aria-hidden="true" viewBox={`${LEFT[step]} 0 136 92`} className="h-24 w-auto">
      {PICTURES[step]}
    </svg>
  );
}
