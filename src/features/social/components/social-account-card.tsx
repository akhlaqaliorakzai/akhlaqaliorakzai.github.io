import { useState } from "react";
import { toast } from "sonner";
import { Loader2, RefreshCw, Save } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/services/api-client";
import { creatorProfileService } from "@/services/creator-profile.service";
import { CAMPAIGN_PLATFORM_META } from "@/constants/campaign-platforms";
import { useAuthProviders } from "@/features/auth/hooks/use-auth-providers";
import { SocialAccountStatusBadge } from "./social-account-status-badge";
import { MetricReviewStatusBadge } from "./metric-review-status-badge";
import { MetricsSubmitDialog } from "./metrics-submit-dialog";
import type { CampaignPlatform } from "@/types/campaign-management";
import type { CreatorSocialAccount, SocialMetricSubmission } from "@/types/social";
import { formatDate } from "@/utils/format";

interface SocialAccountCardProps {
  platform: CampaignPlatform;
  account: CreatorSocialAccount | undefined;
  isRequired: boolean;
  onAccountChange: (account: CreatorSocialAccount) => void;
}

export function SocialAccountCard({ platform, account, isRequired, onAccountChange }: SocialAccountCardProps) {
  const meta = CAMPAIGN_PLATFORM_META[platform];
  const Icon = meta.icon;
  const providers = useAuthProviders();
  const [urlInput, setUrlInput] = useState(account?.profileUrl ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [submissions, setSubmissions] = useState<SocialMetricSubmission[]>(account?.metricSubmissions ?? []);

  const canSyncFromApi = platform === "YOUTUBE" && providers?.youtube.enabled === true;

  async function handleSync() {
    setIsSyncing(true);
    try {
      const { account: updatedAccount, submission } = await creatorProfileService.syncSocialAccount(platform);
      onAccountChange(updatedAccount);
      setSubmissions((prev) => [submission, ...prev]);
      toast.success(`${meta.label} stats synced`);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't sync from YouTube.";
      toast.error("Couldn't sync", { description: message });
    } finally {
      setIsSyncing(false);
    }
  }

  async function handleSaveUrl() {
    if (!urlInput.trim()) return;
    setIsSaving(true);
    try {
      const updated = await creatorProfileService.upsertSocialAccount(platform, urlInput.trim());
      onAccountChange(updated);
      toast.success(`${meta.label} profile saved`);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't save that profile link.";
      toast.error("Couldn't save", { description: message });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4 p-5" data-testid={`social-account-card-${platform}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-muted-foreground" />
          <span className="font-medium">{meta.label}</span>
          {isRequired && <span className="text-xs text-muted-foreground">(required)</span>}
        </div>
        {account && <SocialAccountStatusBadge status={account.status} />}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder={`https://${platform === "X" ? "x.com" : "..."}/yourhandle`}
          className="flex-1"
        />
        <Button type="button" size="sm" variant="outline" disabled={isSaving} onClick={() => void handleSaveUrl()}>
          {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save
        </Button>
      </div>

      {account && (
        <div className="flex flex-col gap-3 border-t border-border-subtle pt-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">
              Statistics {canSyncFromApi ? "(real, API-verified)" : "(self-reported)"}
            </p>
            {canSyncFromApi ? (
              <Button type="button" size="sm" variant="outline" disabled={isSyncing} onClick={() => void handleSync()}>
                {isSyncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                Sync from YouTube
              </Button>
            ) : (
              <MetricsSubmitDialog platform={platform} onSubmitted={(s) => setSubmissions((prev) => [s, ...prev])} />
            )}
          </div>

          {submissions.length === 0 ? (
            <p className="text-xs text-muted-foreground">No statistics submitted yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {submissions.map((s) => (
                <li
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface-elevated/60 px-3 py-2 text-xs"
                >
                  <span className="text-muted-foreground">
                    {[
                      s.followerCount !== null ? `${s.followerCount.toLocaleString()} followers` : null,
                      s.followingCount !== null ? `${s.followingCount.toLocaleString()} following` : null,
                      s.postCount !== null ? `${s.postCount.toLocaleString()} posts` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}{" "}
                    &middot; {formatDate(s.createdAt)}
                  </span>
                  <MetricReviewStatusBadge status={s.status} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
