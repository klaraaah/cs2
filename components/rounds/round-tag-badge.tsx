import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const TAG_CONFIG: Record<string, { label: string; className: string }> = {
  PISTOL_WIN:             { label: "Pistol ✓",         className: "bg-violet-700/80 text-violet-100" },
  PISTOL_LOSS:            { label: "Pistol ✗",         className: "bg-violet-900/80 text-violet-300" },
  ECO_WIN:                { label: "Eko ✓",            className: "bg-green-700/80 text-green-100" },
  ECO_LOSS:               { label: "Eko ✗",            className: "bg-red-800/80 text-red-200" },
  FORCE_BUY_WIN:          { label: "Force ✓",          className: "bg-lime-700/80 text-lime-100" },
  FORCE_BUY_LOSS:         { label: "Force ✗",          className: "bg-orange-700/80 text-orange-100" },
  FULL_BUY_WIN:           { label: "Full buy ✓",       className: "bg-emerald-700/80 text-emerald-100" },
  FULL_BUY_LOSS:          { label: "Full buy ✗",       className: "bg-rose-800/80 text-rose-200" },
  SAVE:                   { label: "Save",             className: "bg-gray-700/80 text-gray-300" },
  OVERTIME_PISTOL:        { label: "OT Pistol",        className: "bg-purple-800/80 text-purple-200" },
  LOST_5V3:               { label: "5v3 ztraceno",     className: "bg-red-900 text-red-200 border border-red-700" },
  LATE_ROTATION:          { label: "Pozdní rotace",    className: "bg-orange-900 text-orange-200 border border-orange-700" },
  FAILED_RETAKE:          { label: "Selhání retake",   className: "bg-yellow-900 text-yellow-200 border border-yellow-700" },
  NO_TRADE:               { label: "Bez výměny",       className: "bg-amber-900 text-amber-200 border border-amber-700" },
  LOW_UTILITY_USAGE:      { label: "Málo utility",     className: "bg-stone-700 text-stone-200 border border-stone-600" },
  OPENING_DEATH_UNTRADED: { label: "Opening nevym.",   className: "bg-red-900/70 text-red-200 border border-red-700" },
};

interface RoundTagBadgeProps {
  tag: string | null | undefined;
  className?: string;
}

export function RoundTagBadge({ tag, className }: RoundTagBadgeProps) {
  if (!tag) return <Badge variant="muted" className={className}>–</Badge>;

  const config = TAG_CONFIG[tag];
  if (!config) return <Badge variant="outline" className={className}>{tag}</Badge>;

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        config.className,
        className
      )}
    >
      {config.label}
    </span>
  );
}
