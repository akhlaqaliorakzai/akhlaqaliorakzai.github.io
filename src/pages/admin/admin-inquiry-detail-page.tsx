import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AlertCircle, ArrowLeft, ArrowUpRight, Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { PageLoader } from "@/components/shared/page-loader";
import { CampaignInquiryStatusBadge } from "@/features/admin/components/campaign-inquiry-status-badge";
import { APP_ROUTES } from "@/constants/app-routes";
import { adminCampaignInquiriesService } from "@/services/admin-campaign-inquiries.service";
import { ApiError } from "@/services/api-client";
import type { AdminCampaignInquiryDetail, CampaignInquiryStatus } from "@/types/campaign-inquiry";
import { formatDate } from "@/utils/format";

const STATUS_OPTIONS: CampaignInquiryStatus[] = ["NEW", "REVIEWING", "CONTACTED", "ACCEPTED", "DECLINED", "CLOSED"];

export default function AdminInquiryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [inquiry, setInquiry] = useState<AdminCampaignInquiryDetail | undefined>(undefined);
  const [notFound, setNotFound] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

  const [statusDraft, setStatusDraft] = useState<CampaignInquiryStatus>("NEW");
  const [notesDraft, setNotesDraft] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  function refresh(isRetry = false) {
    if (!id) return;
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    adminCampaignInquiriesService
      .get(id)
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setInquiry(res.inquiry);
        setStatusDraft(res.inquiry.status);
        setNotesDraft(res.inquiry.adminNotes ?? "");
        setNotFound(false);
        setHasError(false);
      })
      .catch((err) => {
        if (requestId !== requestIdRef.current) return;
        // A genuine 404 ("this inquiry doesn't exist") is a dead end, never
        // retry-able. Any other failure (network blip, 500) is.
        if (err instanceof ApiError && err.status === 404) setNotFound(true);
        else setHasError(true);
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    refresh(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function handleSave() {
    if (!id) return;
    setIsSaving(true);
    try {
      const res = await adminCampaignInquiriesService.updateStatus(id, {
        status: statusDraft,
        adminNotes: notesDraft.trim() || undefined,
      });
      setInquiry(res.inquiry);
      setStatusDraft(res.inquiry.status);
      setNotesDraft(res.inquiry.adminNotes ?? "");
      toast.success("Inquiry updated");
    } catch (err) {
      // Deliberately does not reset statusDraft/notesDraft on failure — the
      // admin's unsaved edit stays exactly as typed so nothing is lost.
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't update inquiry", { description: message });
    } finally {
      setIsSaving(false);
    }
  }

  if (hasError && !inquiry) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load this inquiry"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => refresh(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (notFound) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center">
        <h1 className="text-xl font-semibold">Inquiry not found</h1>
        <Link to={APP_ROUTES.admin.inquiries} className="text-sm text-accent-violet hover:underline">
          Back to inquiries
        </Link>
      </div>
    );
  }

  if (!inquiry) return <PageLoader />;

  const hasUnsavedChanges = statusDraft !== inquiry.status || notesDraft.trim() !== (inquiry.adminNotes ?? "");

  return (
    <div className="flex flex-col gap-6">
      <Link
        to={APP_ROUTES.admin.inquiries}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to inquiries
      </Link>

      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{inquiry.contactName}</h1>
        <CampaignInquiryStatusBadge status={inquiry.status} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-3 p-5">
            <h2 className="text-lg font-semibold">Contact</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Company</p>
                <p className="text-sm font-medium">{inquiry.companyName}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Email</p>
                <a
                  href={`mailto:${inquiry.email}`}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-violet hover:underline"
                >
                  <Mail className="h-3.5 w-3.5" />
                  {inquiry.email}
                </a>
              </div>
              {inquiry.website && (
                <div>
                  <p className="text-xs text-muted-foreground">Website</p>
                  <a
                    href={inquiry.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-violet hover:underline"
                  >
                    {inquiry.website}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}
            </div>
          </Card>

          <Card className="flex flex-col gap-3 p-5">
            <h2 className="text-lg font-semibold">Campaign</h2>
            <div>
              <p className="text-xs text-muted-foreground">Objective</p>
              <p className="text-sm">{inquiry.objective}</p>
            </div>
            {inquiry.budgetRange && (
              <div>
                <p className="text-xs text-muted-foreground">Budget range</p>
                <p className="text-sm">{inquiry.budgetRange}</p>
              </div>
            )}
            <div>
              <p className="text-xs text-muted-foreground">Details</p>
              <p className="whitespace-pre-wrap text-sm leading-relaxed">{inquiry.details}</p>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-4 p-5">
            <h2 className="text-lg font-semibold">Status</h2>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inquiry-status">Status</Label>
              <Select value={statusDraft} onValueChange={(v) => setStatusDraft(v as CampaignInquiryStatus)}>
                <SelectTrigger id="inquiry-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option.charAt(0) + option.slice(1).toLowerCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inquiry-notes">Internal notes</Label>
              <Textarea
                id="inquiry-notes"
                rows={5}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Visible to Admins only — never shown to the submitter or on the public website."
                maxLength={2000}
              />
            </div>

            <Button onClick={() => void handleSave()} disabled={isSaving || !hasUnsavedChanges} className="w-fit">
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save changes
            </Button>
          </Card>

          <Card className="flex flex-col gap-3 p-5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Submitted</span>
              <span className="font-medium">{formatDate(inquiry.createdAt)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Last updated</span>
              <span className="font-medium">{formatDate(inquiry.updatedAt)}</span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
