interface SparklineProps {
  points: (number | null)[];
  width?: number;
  height?: number;
}

export default function Sparkline({ points, width = 96, height = 28 }: SparklineProps) {
  const values = points.filter((p): p is number => p != null && !Number.isNaN(p));
  if (values.length < 2) {
    return <svg width={width} height={height} aria-hidden className="text-muted" />;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = width / (values.length - 1);
  const pts = values.map((v, i) => ({
    x: i * step,
    y: height - 3 - ((v - min) / span) * (height - 6),
  }));
  const coords = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  // approximate total path length for the dash-draw animation
  const len = pts.slice(1).reduce((acc, p, i) => {
    const prev = pts[i];
    return acc + Math.hypot(p.x - prev.x, p.y - prev.y);
  }, 0);
  const down = values[values.length - 1] <= values[0];
  const color = down ? "#22c55e" : "#ef4444";
  return (
    <svg width={width} height={height} aria-hidden className="overflow-visible">
      <polyline
        points={coords.join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        strokeLinejoin="round"
        strokeLinecap="round"
        className="pp-draw"
        style={{ ["--dash-len" as string]: `${Math.ceil(len)}`, filter: `drop-shadow(0 0 3px ${color}55)` } as React.CSSProperties}
      />
    </svg>
  );
}
