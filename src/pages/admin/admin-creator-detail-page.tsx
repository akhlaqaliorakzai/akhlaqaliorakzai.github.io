import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, Briefcase, CircleDollarSign, ExternalLink, Share2, Users2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { PageLoader } from "@/components/shared/page-loader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { AccountStatusToggle } from "@/components/shared/account-status-toggle";
import { SocialAccountStatusBadge } from "@/features/social/components/social-account-status-badge";
import { MetricReviewStatusBadge } from "@/features/social/components/metric-review-status-badge";
import { ReferralStatusBadge } from "@/features/finance/components/referral-status-badge";
import { CampaignStatusBadge } from "@/features/campaign-management/components/campaign-status-badge";
import { PARTICIPANT_STATUS_META } from "@/constants/campaign-lifecycle-status";
import { CAMPAIGN_PLATFORM_META } from "@/constants/campaign-platforms";
import { APP_ROUTES } from "@/constants/app-routes";
import { ApiError } from "@/services/api-client";
import { adminDirectoryService } from "@/services/admin-directory.service";
import type { AdminCreatorDetail } from "@/types/admin-creator";
import { formatDate } from "@/utils/format";

export default function AdminCreatorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<AdminCreatorDetail | undefined>(undefined);
  const [notFound, setNotFound] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

  function load(isRetry: boolean) {
    if (!id) return;
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    adminDirectoryService
      .getCreatorDetail(id)
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setDetail(res);
        setNotFound(false);
        setHasError(false);
      })
      .catch((err) => {
        if (requestId !== requestIdRef.current) return;
        // A genuine 404 ("this creator doesn't exist") is a dead end, never
        // retry-able. Any other failure (network blip, 500) is — collapsing
        // both into the same "not found" message would be misleading and
        // would strand the admin with no way back except full navigation.
        if (err instanceof ApiError && err.status === 404) setNotFound(true);
        else setHasError(true);
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (hasError && !detail) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load this creator"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => load(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (notFound) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center">
        <h1 className="text-xl font-semibold">Creator not found</h1>
        <Link to={APP_ROUTES.admin.creators} className="text-sm text-accent-violet hover:underline">
          Back to creators
        </Link>
      </div>
    );
  }

  if (!detail) return <PageLoader />;

  const { creator, referralInfo, participations } = detail;

  async function handleToggleStatus(isActive: boolean) {
    if (!id) return;
    try {
      await adminDirectoryService.setCreatorActiveStatus(id, isActive);
      toast.success(isActive ? "Creator reactivated" : "Creator deactivated");
      setDetail((prev) => (prev ? { ...prev, creator: { ...prev.creator, user: { ...prev.creator.user, isActive } } } : prev));
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't update this creator's status.";
      toast.error("Couldn't update status", { description: message });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Link
        to={APP_ROUTES.admin.creators}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to creators
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{creator.displayName}</h1>
          <Badge variant={creator.user.isActive ? "success" : "destructive"}>
            {creator.user.isActive ? "Active" : "Deactivated"}
          </Badge>
        </div>
        <AccountStatusToggle
          isActive={creator.user.isActive}
          entityLabel={creator.displayName}
          onConfirm={() => handleToggleStatus(!creator.user.isActive)}
        />
      </div>
      <p className="-mt-4 text-sm text-muted-foreground">
        {creator.user.email} · Joined {formatDate(creator.createdAt)}
      </p>

      {/*
        A small, consistent action area rather than a fifth tab — these
        link out to the existing Payouts page (payment records / creator
        wallets), pre-filtered to this creator via APP_ROUTES.admin's
        payoutsForCreator/walletsForCreator builders. No financial data is
        duplicated here; this page only ever links to the authoritative
        page for it.
      */}
      <div className="-mt-2 flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" asChild>
          <Link to={APP_ROUTES.admin.payoutsForCreator(creator.id)}>
            <CircleDollarSign className="h-3.5 w-3.5" />
            View payment history
          </Link>
        </Button>
        <Button variant="secondary" size="sm" asChild>
          <Link to={APP_ROUTES.admin.walletsForCreator(creator.id)}>
            <Wallet className="h-3.5 w-3.5" />
            View wallets
          </Link>
        </Button>
      </div>

      <Tabs defaultValue="profile">
        <TabsList className="flex-wrap">
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="social">Social accounts</TabsTrigger>
          <TabsTrigger value="referrals">Referrals</TabsTrigger>
          <TabsTrigger value="campaigns">Campaign participation</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="mt-6">
          <Card className="flex flex-col gap-4 p-5">
            <div>
              <p className="text-xs text-muted-foreground">Country / region</p>
              <p className="font-medium">{creator.countryRegion ?? "Not provided"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Bio</p>
              <p className="text-sm leading-relaxed">{creator.bio || "No bio provided."}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Referral code</p>
              <code className="text-sm">{creator.referralCode}</code>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="social" className="mt-6">
          {creator.socialAccounts.length === 0 ? (
            <EmptyState
              icon={Share2}
              title="No social accounts submitted"
              description="This creator hasn't added any platform links yet."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {creator.socialAccounts.map((account) => {
                const meta = CAMPAIGN_PLATFORM_META[account.platform];
                const Icon = meta.icon;
                return (
                  <Card key={account.id} className="flex flex-col gap-3 p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Icon className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium">{meta.label}</span>
                      </div>
                      <SocialAccountStatusBadge status={account.status} />
                    </div>
                    <a
                      href={account.profileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex w-fit items-center gap-1.5 text-sm text-accent-violet hover:underline"
                    >
                      {account.profileUrl}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    {account.metricSubmissions && account.metricSubmissions.length > 0 && (
                      <div className="flex flex-col gap-1.5 border-t border-border-subtle pt-3">
                        <p className="text-xs font-medium text-muted-foreground">Statistics history</p>
                        {account.metricSubmissions.map((submission) => (
                          <div key={submission.id} className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">
                              {[
                                submission.followerCount !== null ? `${submission.followerCount.toLocaleString()} followers` : null,
                                submission.postCount !== null ? `${submission.postCount.toLocaleString()} posts` : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}{" "}
                              ({submission.source === "API_VERIFIED" ? "API-verified" : "self-reported"}) ·{" "}
                              {formatDate(submission.createdAt)}
                            </span>
                            <MetricReviewStatusBadge status={submission.status} />
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="referrals" className="mt-6">
          <div className="flex flex-col gap-4">
            <Card className="p-5">
              <h2 className="text-lg font-semibold">Referred by</h2>
              {referralInfo.referredBy ? (
                <div className="mt-3 flex items-center justify-between">
                  <p className="font-medium">{referralInfo.referredBy.referrer.displayName}</p>
                  <ReferralStatusBadge status={referralInfo.referredBy.status} />
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">Not referred by anyone.</p>
              )}
            </Card>
            <div>
              <h2 className="text-lg font-semibold">Referrals made</h2>
              {referralInfo.referralsMade.length === 0 ? (
                <div className="mt-3">
                  <EmptyState icon={Users2} title="No referrals made" description="This creator hasn't referred anyone yet." />
                </div>
              ) : (
                <div className="mt-3 flex flex-col gap-2">
                  {referralInfo.referralsMade.map((r) => (
                    <Card key={r.id} className="flex items-center justify-between p-4">
                      <p className="font-medium">{r.referred.displayName}</p>
                      <ReferralStatusBadge status={r.status} />
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="campaigns" className="mt-6">
          {participations.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title="No campaign participation"
              description="This creator hasn't been accepted into any campaign yet."
            />
          ) : (
            <div className="flex flex-col gap-2">
              {participations.map((p) => (
                <Card key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                  <div>
                    <p className="font-medium">{p.campaign?.title}</p>
                    <p className="text-xs text-muted-foreground">Since {formatDate(p.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {p.campaign?.status && <CampaignStatusBadge status={p.campaign.status} />}
                    <Badge variant={PARTICIPANT_STATUS_META[p.status].variant}>
                      {PARTICIPANT_STATUS_META[p.status].label}
                    </Badge>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
