import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, ListChecks, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { CAMPAIGN_PLATFORM_META, CAMPAIGN_PLATFORM_OPTIONS } from "@/constants/campaign-platforms";
import { brandCampaignsService } from "@/services/brand-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { CampaignDeliverable, CampaignPlatform } from "@/types/campaign-management";
import { formatDate } from "@/utils/format";

interface BrandDeliverablesPanelProps {
  campaignId: string;
  /** Only false once the campaign is PENDING_REVIEW, APPROVED, or REJECTED — see campaign-review-lifecycle.ts's canBrandEditCampaign on the backend, which this mirrors. */
  canEdit: boolean;
}

export function BrandDeliverablesPanel({ campaignId, canEdit }: BrandDeliverablesPanelProps) {
  const [deliverables, setDeliverables] = useState<CampaignDeliverable[] | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [platform, setPlatform] = useState<CampaignPlatform | "">("");
  const [dueDate, setDueDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  function load(isRetry = false) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    brandCampaignsService
      .listDeliverables(campaignId)
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setDeliverables(res.deliverables);
        setHasError(false);
        hasLoadedOnceRef.current = true;
      })
      .catch(() => {
        if (requestId !== requestIdRef.current) return;
        // A failed refresh after an already-successful load (e.g. right
        // after adding a deliverable) must not replace the visible list
        // with a full-panel error — the create itself already succeeded,
        // so this just means the view may be stale.
        if (hasLoadedOnceRef.current) {
          toast.error("Couldn't refresh deliverables", { description: "Showing what was last loaded." });
        } else {
          setHasError(true);
        }
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  async function handleCreate() {
    setIsSubmitting(true);
    try {
      await brandCampaignsService.createDeliverable(campaignId, {
        title,
        description: description || undefined,
        platform: platform || null,
        dueDate: dueDate || null,
      });
      toast.success("Deliverable added");
      setTitle("");
      setDescription("");
      setPlatform("");
      setDueDate("");
      setShowForm(false);
      load(false);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't add deliverable", { description: message });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Deliverables</h2>
        {canEdit && (
          <Button size="sm" variant="secondary" onClick={() => setShowForm((v) => !v)}>
            <Plus className="h-3.5 w-3.5" />
            Add deliverable
          </Button>
        )}
      </div>

      {!canEdit && (
        <p className="text-xs text-muted-foreground">
          Deliverables can't be changed while this campaign is pending review, approved, or rejected.
        </p>
      )}

      {showForm && canEdit && (
        <Card className="flex flex-col gap-3 p-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="brand-deliverable-title">Title</Label>
            <Input id="brand-deliverable-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="brand-deliverable-description">Description</Label>
            <Textarea
              id="brand-deliverable-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label>Platform</Label>
              <Select value={platform} onValueChange={(v) => setPlatform(v as CampaignPlatform)}>
                <SelectTrigger>
                  <SelectValue placeholder="No specific platform" />
                </SelectTrigger>
                <SelectContent>
                  {CAMPAIGN_PLATFORM_OPTIONS.map((p) => (
                    <SelectItem key={p} value={p}>
                      {CAMPAIGN_PLATFORM_META[p].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="brand-deliverable-due">Due date</Label>
              <Input id="brand-deliverable-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>
          <Button
            size="sm"
            disabled={title.trim().length < 2 || isSubmitting}
            onClick={() => void handleCreate()}
            className="w-fit"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Save deliverable
          </Button>
        </Card>
      )}

      {hasError && deliverables === null ? (
        <EmptyState
          icon={AlertCircle}
          title="Couldn't load deliverables"
          description="Something went wrong reaching the server. Check your connection and try again."
          actionLabel="Retry"
          onAction={() => load(true)}
          isActionLoading={isRetrying}
        />
      ) : deliverables === null ? (
        <Skeleton className="h-24 rounded-xl" />
      ) : deliverables.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No deliverables yet"
          description="Add at least one deliverable before submitting this campaign for review."
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {deliverables.map((d) => (
            <Card key={d.id} className="flex items-center justify-between gap-4 p-4">
              <div className="min-w-0">
                <p className="font-medium">{d.title}</p>
                {d.description && <p className="mt-0.5 text-sm text-muted-foreground">{d.description}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                {d.platform && <span>{CAMPAIGN_PLATFORM_META[d.platform].label}</span>}
                {d.dueDate && <span>Due {formatDate(d.dueDate)}</span>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
