import { useEffect, useState } from "react";
import { Building2, Mail, X } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { AccountStatusToggle } from "@/components/shared/account-status-toggle";
import { CreateInvitationDialog } from "@/features/admin/components/create-invitation-dialog";
import { ApiError } from "@/services/api-client";
import { adminDirectoryService, type AdminBrandListItem } from "@/services/admin-directory.service";
import type { AdminBrandInvitation, InvitationStatus } from "@/types/admin-account";
import { formatDate } from "@/utils/format";

const INVITATION_STATUS_META: Record<InvitationStatus, { label: string; variant: "default" | "destructive" | "success" }> = {
  PENDING: { label: "Pending", variant: "default" },
  ACCEPTED: { label: "Accepted", variant: "success" },
  EXPIRED: { label: "Expired", variant: "destructive" },
  REVOKED: { label: "Revoked", variant: "destructive" },
};

function invitationStatusMeta(invitation: AdminBrandInvitation) {
  if (invitation.expired) return INVITATION_STATUS_META.EXPIRED;
  return INVITATION_STATUS_META[invitation.status];
}

export default function AdminBrandsPage() {
  const [brands, setBrands] = useState<AdminBrandListItem[] | null>(null);
  const [invitations, setInvitations] = useState<AdminBrandInvitation[] | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AdminBrandInvitation | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);

  function loadBrands() {
    adminDirectoryService.listBrands().then((res) => setBrands(res.brands));
  }

  function loadInvitations() {
    adminDirectoryService.listBrandInvitations().then((res) => setInvitations(res.invitations));
  }

  useEffect(() => {
    loadBrands();
    loadInvitations();
  }, []);

  async function handleToggleBrandStatus(brand: AdminBrandListItem, isActive: boolean) {
    try {
      await adminDirectoryService.setBrandActiveStatus(brand.id, isActive);
      toast.success(isActive ? "Brand reactivated" : "Brand deactivated");
      loadBrands();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't update that brand's status.";
      toast.error("Couldn't update status", { description: message });
    }
  }

  async function handleRevoke() {
    if (!revokeTarget) return;
    setIsRevoking(true);
    try {
      await adminDirectoryService.revokeBrandInvitation(revokeTarget.id);
      toast.success("Invitation revoked");
      loadInvitations();
      setRevokeTarget(null);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't revoke that invitation.";
      toast.error("Couldn't revoke invitation", { description: message });
    } finally {
      setIsRevoking(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Brands</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Brand accounts are onboarded by invitation — there's no self-registration and no email
          service, so an admin creates the link and delivers it manually.
        </p>
      </div>

      <div>
        <h2 className="text-lg font-semibold">Brand accounts</h2>
        {brands === null ? (
          <div className="mt-3 flex flex-col gap-2.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : brands.length === 0 ? (
          <div className="mt-3">
            <EmptyState icon={Building2} title="No brands yet" description="Invite one below to get started." />
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-2.5">
            {brands.map((brand) => (
              <Card key={brand.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate font-medium">{brand.companyName}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {brand.contactName} · {brand.user.email} · Joined {formatDate(brand.user.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={brand.user.isActive ? "success" : "destructive"}>
                    {brand.user.isActive ? "Active" : "Deactivated"}
                  </Badge>
                  <AccountStatusToggle
                    isActive={brand.user.isActive}
                    entityLabel={brand.companyName}
                    onConfirm={() => handleToggleBrandStatus(brand, !brand.user.isActive)}
                  />
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Invitations</h2>
          <CreateInvitationDialog onCreated={loadInvitations} />
        </div>
        {invitations === null ? (
          <div className="mt-3 flex flex-col gap-2.5">
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : invitations.length === 0 ? (
          <div className="mt-3">
            <EmptyState icon={Mail} title="No invitations yet" description="Invite a brand above to create the first one." />
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-2.5">
            {invitations.map((invitation) => {
              const meta = invitationStatusMeta(invitation);
              const canRevoke = invitation.status === "PENDING" && !invitation.expired;
              return (
                <Card key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{invitation.companyName}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {invitation.contactName} · {invitation.email} · Invited {formatDate(invitation.createdAt)}
                      {invitation.referredByCreator && <> · Referred by {invitation.referredByCreator.displayName}</>}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                    {canRevoke && (
                      <Button type="button" size="sm" variant="outline" onClick={() => setRevokeTarget(invitation)}>
                        <X className="h-3.5 w-3.5" />
                        Revoke
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={revokeTarget !== null}
        onOpenChange={(open) => !open && setRevokeTarget(null)}
        title="Revoke this invitation?"
        description={`${revokeTarget?.companyName ?? "This brand"} won't be able to use this invitation link anymore. This can't be undone, but you can send a new invitation afterward.`}
        confirmLabel="Revoke"
        confirmVariant="destructive"
        isConfirming={isRevoking}
        onConfirm={() => void handleRevoke()}
      />
    </div>
  );
}
