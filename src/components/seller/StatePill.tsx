type StatePillProps = {
  value: string | null | undefined;
  label?: string;
};

const tones: Record<string, string> = {
  positive: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  warning: "bg-amber-500/10 text-amber-800 dark:text-amber-200",
  danger: "bg-destructive/10 text-destructive",
  info: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  neutral: "bg-muted text-muted-foreground",
};

export default function StatePill({ value, label }: StatePillProps) {
  const normalized = String(value ?? "unknown").toLowerCase().replaceAll("_", " ");
  const tone = ["paid", "delivered", "refunded", "approved", "active", "collected"].includes(normalized)
    ? "positive"
    : ["failed", "cancelled", "rejected", "suspended"].includes(normalized)
      ? "danger"
      : ["processing", "initiating", "unknown", "requested", "approved for return", "seller refund due", "return requested"].includes(normalized)
        ? "warning"
        : ["queued", "accepted", "preparing", "shipped", "out for delivery", "ready for pickup"].includes(normalized)
          ? "info"
          : "neutral";
  const text = label ?? normalized.replace(/\b\w/g, (letter) => letter.toUpperCase());

  return (
    <span className={`inline-flex max-w-full items-center rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone]}`}>
      <span className="truncate">{text}</span>
    </span>
  );
}
