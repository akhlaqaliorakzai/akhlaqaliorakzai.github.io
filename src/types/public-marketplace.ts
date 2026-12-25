/**
 * Shared by the old public-marketplace demo's status/platform badge maps
 * (`constants/status.ts`'s `CAMPAIGN_STATUS_META`, `constants/platform-icons.tsx`'s
 * `PLATFORM_ICONS`) — both kept after Task 46 removed the public
 * Projects/Creators pages themselves, because `features/tracking/components/
 * creator-performance-table.tsx` (an already-unused, pre-existing component
 * deliberately left untouched by that cleanup — see Task 46's final report)
 * still imports `DELIVERABLE_STATUS_META` from the same file, which in turn
 * needs these two types to type-check.
 *
 * Deliberately does NOT restore the old `Project` interface or
 * `ProjectCategory` type from the removed `types/project.ts` — both were
 * genuinely Project-specific and have no remaining consumer.
 */
export type CampaignStatus = "open" | "filling-fast" | "upcoming" | "closed";
export type Platform = "X" | "YouTube" | "TikTok" | "Instagram" | "Farcaster" | "Discord";
