import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";

interface StatTileProps {
  icon: LucideIcon;
  label: string;
  value: string;
  sublabel?: string;
}

export function StatTile({ icon: Icon, label, value, sublabel }: StatTileProps) {
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-violet/15 text-accent-violet">
          <Icon className="h-4 w-4" />
        </span>
        {label}
      </div>
      <div>
        <p className="text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
        {sublabel && <p className="text-xs text-muted-foreground">{sublabel}</p>}
      </div>
    </Card>
  );
}
