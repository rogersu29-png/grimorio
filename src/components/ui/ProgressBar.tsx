interface ProgressBarProps {
  value: number;
  label?: string;
  tone?: "emerald" | "gold";
  size?: "sm" | "lg";
}

export function ProgressBar({ value, label, tone = "emerald", size = "sm" }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={`progress-track ${size === "lg" ? "lg" : ""}`}
      role="progressbar"
      aria-label={label ?? "Progreso"}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`progress-fill ${tone === "gold" ? "gold" : ""}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
