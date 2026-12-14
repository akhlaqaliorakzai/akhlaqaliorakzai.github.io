import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ListChecks, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { CAMPAIGN_PLATFORM_META, CAMPAIGN_PLATFORM_OPTIONS } from "@/constants/campaign-platforms";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { CampaignDeliverable, CampaignPlatform } from "@/types/campaign-management";
import { formatDate } from "@/utils/format";

export function AdminDeliverablesPanel({ campaignId }: { campaignId: string }) {
  const [deliverables, setDeliverables] = useState<CampaignDeliverable[] | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [platform, setPlatform] = useState<CampaignPlatform | "">("");
  const [dueDate, setDueDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  function refresh() {
    adminCampaignsService.listDeliverables(campaignId).then((res) => setDeliverables(res.deliverables));
  }

  useEffect(refresh, [campaignId]);

  async function handleCreate() {
    setIsSubmitting(true);
    try {
      await adminCampaignsService.createDeliverable(campaignId, {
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
      refresh();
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
        <Button size="sm" variant="secondary" onClick={() => setShowForm((v) => !v)}>
          <Plus className="h-3.5 w-3.5" />
          Add deliverable
        </Button>
      </div>

      {showForm && (
        <Card className="flex flex-col gap-3 p-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="deliverable-title">Title</Label>
            <Input id="deliverable-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="deliverable-description">Description</Label>
            <Textarea
              id="deliverable-description"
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
              <Label htmlFor="deliverable-due">Due date</Label>
              <Input id="deliverable-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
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

      {deliverables === null ? (
        <Skeleton className="h-24 rounded-xl" />
      ) : deliverables.length === 0 ? (
        <EmptyState icon={ListChecks} title="No deliverables yet" description="Add what creators need to post for this campaign." />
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
