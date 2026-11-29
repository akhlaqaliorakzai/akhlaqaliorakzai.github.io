import { RotateCcw, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PROJECT_SORT_OPTIONS, type ProjectSort } from "@/features/projects/types/filters";
import type { CampaignStatus, Platform, ProjectCategory } from "@/types";

const CATEGORIES: Array<ProjectCategory | "All"> = [
  "All",
  "DeFi",
  "NFTs",
  "Gaming",
  "AI",
  "Trading",
  "Infrastructure",
  "SocialFi",
];

const PLATFORMS: Array<Platform | "All"> = ["All", "X", "YouTube", "TikTok", "Instagram", "Farcaster", "Discord"];

const STATUSES: Array<CampaignStatus | "All"> = ["All", "open", "filling-fast", "upcoming", "closed"];

const STATUS_LABELS: Record<CampaignStatus | "All", string> = {
  All: "All statuses",
  open: "Open",
  "filling-fast": "Filling fast",
  upcoming: "Upcoming",
  closed: "Closed",
};

export interface ProjectFiltersState {
  search: string;
  category: ProjectCategory | "All";
  platform: Platform | "All";
  status: CampaignStatus | "All";
  sort: ProjectSort;
}

interface ProjectFiltersProps {
  value: ProjectFiltersState;
  onChange: (next: ProjectFiltersState) => void;
  onReset: () => void;
  resultCount: number;
}

export function ProjectFilters({ value, onChange, onReset, resultCount }: ProjectFiltersProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={value.search}
          onChange={(e) => onChange({ ...value, search: e.target.value })}
          placeholder="Search projects, categories, or tags..."
          className="pl-10"
          aria-label="Search projects"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Select value={value.category} onValueChange={(v) => onChange({ ...value, category: v as ProjectCategory | "All" })}>
          <SelectTrigger className="w-auto min-w-36">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            {CATEGORIES.map((category) => (
              <SelectItem key={category} value={category}>
                {category === "All" ? "All categories" : category}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={value.platform} onValueChange={(v) => onChange({ ...value, platform: v as Platform | "All" })}>
          <SelectTrigger className="w-auto min-w-32">
            <SelectValue placeholder="Platform" />
          </SelectTrigger>
          <SelectContent>
            {PLATFORMS.map((platform) => (
              <SelectItem key={platform} value={platform}>
                {platform === "All" ? "All platforms" : platform}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={value.status} onValueChange={(v) => onChange({ ...value, status: v as CampaignStatus | "All" })}>
          <SelectTrigger className="w-auto min-w-32">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((status) => (
              <SelectItem key={status} value={status}>
                {STATUS_LABELS[status]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={value.sort} onValueChange={(v) => onChange({ ...value, sort: v as ProjectSort })}>
          <SelectTrigger className="w-auto min-w-44">
            <SelectValue placeholder="Sort" />
          </SelectTrigger>
          <SelectContent>
            {PROJECT_SORT_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button variant="ghost" size="sm" onClick={onReset} className="text-muted-foreground">
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </Button>

        <span className="ml-auto text-sm text-muted-foreground">
          {resultCount} {resultCount === 1 ? "project" : "projects"}
        </span>
      </div>
    </div>
  );
}
