interface BadgeProps {
  tone?: "default" | "gold" | "emerald" | "bronze" | "mythic" | "rare" | "uncommon" | "common";
  children: React.ReactNode;
}

export function Badge({ tone = "default", children }: BadgeProps) {
  const cls =
    tone === "default"
      ? "badge"
      : tone === "mythic" || tone === "rare" || tone === "uncommon" || tone === "common"
        ? `badge rarity-${tone}`
        : `badge badge-${tone}`;
  return <span className={cls}>{children}</span>;
}
