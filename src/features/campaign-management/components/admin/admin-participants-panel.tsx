import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, UserMinus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { EntityAvatar } from "@/components/shared/entity-avatar";
import { PARTICIPANT_STATUS_META } from "@/constants/campaign-lifecycle-status";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import { adminDirectoryService, type AdminCreatorListItem } from "@/services/admin-directory.service";
import { ApiError } from "@/services/api-client";
import type { CampaignParticipant } from "@/types/campaign-management";
import { Badge } from "@/components/ui/badge";

export function AdminParticipantsPanel({ campaignId }: { campaignId: string }) {
  const [participants, setParticipants] = useState<CampaignParticipant[] | null>(null);
  const [creators, setCreators] = useState<AdminCreatorListItem[] | null>(null);
  const [selectedCreatorId, setSelectedCreatorId] = useState("");
  const [isAssigning, setIsAssigning] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<CampaignParticipant | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  function refresh() {
    adminCampaignsService.listParticipants(campaignId).then((res) => setParticipants(res.participants));
  }

  useEffect(refresh, [campaignId]);
  useEffect(() => {
    adminDirectoryService.listCreators().then((res) => setCreators(res.creators));
  }, []);

  const assignableCreators = creators?.filter(
    (c) => !participants?.some((p) => p.creatorProfileId === c.id && p.status === "ACTIVE"),
  );

  async function handleAssign() {
    if (!selectedCreatorId) return;
    setIsAssigning(true);
    try {
      await adminCampaignsService.assignParticipant(campaignId, selectedCreatorId);
      toast.success("Creator assigned to campaign");
      setSelectedCreatorId("");
      refresh();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't assign creator", { description: message });
    } finally {
      setIsAssigning(false);
    }
  }

  async function handleRemove() {
    if (!removeTarget) return;
    setIsRemoving(true);
    try {
      await adminCampaignsService.removeParticipant(removeTarget.id, "Removed by admin");
      toast.success("Participant removed");
      setRemoveTarget(null);
      refresh();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't remove participant", { description: message });
    } finally {
      setIsRemoving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Participants</h2>

      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Select value={selectedCreatorId} onValueChange={setSelectedCreatorId}>
            <SelectTrigger>
              <SelectValue placeholder="Assign a creator directly" />
            </SelectTrigger>
            <SelectContent>
              {assignableCreators?.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.displayName} ({c.user.email})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button size="sm" disabled={!selectedCreatorId || isAssigning} onClick={() => void handleAssign()}>
          {isAssigning && <Loader2 className="h-4 w-4 animate-spin" />}
          Assign
        </Button>
      </Card>

      {participants === null ? (
        <Skeleton className="h-24 rounded-xl" />
      ) : participants.length === 0 ? (
        <EmptyState icon={Users} title="No participants yet" description="Accept applications or assign a creator directly." />
      ) : (
        <div className="flex flex-col gap-2.5">
          {participants.map((p) => (
            <Card key={p.id} className="flex items-center justify-between gap-4 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <EntityAvatar name={p.creatorProfile?.displayName ?? "Creator"} size="sm" />
                <div className="min-w-0">
                  <p className="truncate font-medium">{p.creatorProfile?.displayName}</p>
                  <p className="truncate text-xs text-muted-foreground">{p.creatorProfile?.countryRegion}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <Badge variant={PARTICIPANT_STATUS_META[p.status].variant}>
                  {PARTICIPANT_STATUS_META[p.status].label}
                </Badge>
                {p.status === "ACTIVE" && (
                  <Button variant="ghost" size="sm" onClick={() => setRemoveTarget(p)}>
                    <UserMinus className="h-3.5 w-3.5" />
                    Remove
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={removeTarget !== null}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        title="Remove this participant?"
        description={`${removeTarget?.creatorProfile?.displayName ?? "This creator"} will lose access to this campaign's deliverables. Their submission history is preserved.`}
        confirmLabel="Remove participant"
        isConfirming={isRemoving}
        onConfirm={() => void handleRemove()}
      />
    </div>
  );
}
