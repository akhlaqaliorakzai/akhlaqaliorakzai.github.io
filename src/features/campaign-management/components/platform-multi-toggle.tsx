import { CAMPAIGN_PLATFORM_META, CAMPAIGN_PLATFORM_OPTIONS } from "@/constants/campaign-platforms";
import type { CampaignPlatform } from "@/types/campaign-management";
import { cn } from "@/utils/cn";

interface PlatformMultiToggleProps {
  value: CampaignPlatform[];
  onChange: (next: CampaignPlatform[]) => void;
}

export function PlatformMultiToggle({ value, onChange }: PlatformMultiToggleProps) {
  function toggle(platform: CampaignPlatform) {
    onChange(value.includes(platform) ? value.filter((p) => p !== platform) : [...value, platform]);
  }

  return (
    <div className="flex flex-wrap gap-2">
      {CAMPAIGN_PLATFORM_OPTIONS.map((platform) => {
        const meta = CAMPAIGN_PLATFORM_META[platform];
        const active = value.includes(platform);
        return (
          <button
            key={platform}
            type="button"
            onClick={() => toggle(platform)}
            aria-pressed={active}
            className={cn(
              "flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
              active
                ? "border-transparent bg-gradient-to-r from-accent-violet to-accent-fuchsia text-white"
                : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            <meta.icon className="h-3.5 w-3.5" />
            {meta.label}
          </button>
        );
      })}
    </div>
  );
}
