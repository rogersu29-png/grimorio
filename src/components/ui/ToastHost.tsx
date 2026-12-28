export interface ToastMessage {
  id: number;
  text: string;
  tone: "emerald" | "bronze";
}

interface ToastHostProps {
  toasts: ToastMessage[];
}

export function ToastHost({ toasts }: ToastHostProps) {
  if (toasts.length === 0) return null;
  return (
    <div className="toast-host" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone === "bronze" ? "bronze" : ""}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
