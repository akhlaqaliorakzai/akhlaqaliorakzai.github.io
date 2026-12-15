// Mirrors backend/src/modules/admin/creators-directory.service.ts's response
// shapes. Kept in sync by hand, same convention as campaign-management.ts,
// social.ts, and finance.ts — deliberately NOT re-exported from
// types/index.ts's barrel for the same reason those aren't either: import
// directly from "@/types/admin-creator".
import type { CreatorSocialAccount } from "./social";
import type { OwnReferralInfo } from "./finance";
import type { CampaignParticipant } from "./campaign-management";

export interface AdminCreatorSearchResult {
  id: string;
  displayName: string;
  countryRegion: string | null;
  bio: string;
  referralCode: string;
  createdAt: string;
  updatedAt: string;
  socialAccounts: CreatorSocialAccount[];
  user: { email: string; isActive: boolean; createdAt: string };
}

export interface AdminCreatorDetail {
  creator: AdminCreatorSearchResult;
  referralInfo: OwnReferralInfo;
  participations: CampaignParticipant[];
}
