import { useState } from "react";
import { Search, SearchX } from "lucide-react";
import { Container } from "@/components/shared/container";
import { EmptyState } from "@/components/shared/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CreatorRow } from "@/features/creators/components/creator-row";
import { useCreators } from "@/features/creators/hooks/use-creators";
import type { CreatorSort } from "@/services/creators.service";
import type { ProjectCategory } from "@/types";

const CATEGORY_TABS: Array<ProjectCategory | "All"> = ["All", "DeFi", "NFTs", "Gaming", "AI", "Trading"];

const SORT_OPTIONS: { value: CreatorSort; label: string }[] = [
  { value: "rank", label: "Overall rank" },
  { value: "engagement", label: "Engagement" },
  { value: "reach", label: "Reach" },
  { value: "rate", label: "Rate / post" },
];

export default function CreatorsPage() {
  const [category, setCategory] = useState<ProjectCategory | "All">("All");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<CreatorSort>("rank");

  const { data, loading } = useCreators({ category, search, sort });

  return (
    <div className="py-14 sm:py-20">
      <Container>
        <div className="max-w-2xl">
          <span className="text-xs font-medium uppercase tracking-wider text-accent-violet">
            Creator directory
          </span>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            This week's league table
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            Ranked by real performance across categories. Shortlist anyone to start building your
            campaign lineup.
          </p>
        </div>

        <div className="mt-10 flex flex-col gap-5">
          <Tabs value={category} onValueChange={(v) => setCategory(v as ProjectCategory | "All")}>
            <TabsList className="flex-wrap">
              {CATEGORY_TABS.map((tab) => (
                <TabsTrigger key={tab} value={tab}>
                  {tab}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or handle..."
                className="pl-10"
                aria-label="Search creators"
              />
            </div>

            <Select value={sort} onValueChange={(v) => setSort(v as CreatorSort)}>
              <SelectTrigger className="w-auto min-w-44 sm:shrink-0">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    Sort by {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2.5">
          {loading ? (
            Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-[68px] rounded-xl" />)
          ) : data.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title="No creators match that search"
              description="Try a different name, handle, or category tab."
            />
          ) : (
            data.map((creator) => <CreatorRow key={creator.id} creator={creator} />)
          )}
        </div>
      </Container>
    </div>
  );
}
