import { useEffect, useRef, useState } from "react";
import { AlertCircle, Building2, Mail, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { AccountStatusToggle } from "@/components/shared/account-status-toggle";
import { CreateInvitationDialog } from "@/features/admin/components/create-invitation-dialog";
import { ApiError } from "@/services/api-client";
import { adminDirectoryService, type AdminBrandListItem } from "@/services/admin-directory.service";
import type { AdminBrandInvitation, InvitationStatus } from "@/types/admin-account";
import type { PaginatedResult } from "@/types/campaign-management";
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
  // --- Brand directory: search + pagination, with race-safe retry ---
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<PaginatedResult<AdminBrandListItem> | null>(null);
  const [hasBrandsError, setHasBrandsError] = useState(false);
  const [isRetryingBrands, setIsRetryingBrands] = useState(false);
  const brandsRequestIdRef = useRef(0);

  function loadBrands(isRetry: boolean = false) {
    const requestId = ++brandsRequestIdRef.current;
    if (isRetry) setIsRetryingBrands(true);
    adminDirectoryService
      .searchBrands({ search: search || undefined, page, pageSize: 20 })
      .then((res) => {
        if (requestId !== brandsRequestIdRef.current) return;
        setResult(res);
        setHasBrandsError(false);
      })
      .catch(() => {
        if (requestId !== brandsRequestIdRef.current) return;
        setHasBrandsError(true);
      })
      .finally(() => {
        if (requestId !== brandsRequestIdRef.current) return;
        if (isRetry) setIsRetryingBrands(false);
      });
  }

  useEffect(loadBrands, [search, page]);

  // --- Invitations: independent load/error/retry state from the directory above ---
  const [invitations, setInvitations] = useState<AdminBrandInvitation[] | null>(null);
  const [hasInvitationsError, setHasInvitationsError] = useState(false);
  const [isRetryingInvitations, setIsRetryingInvitations] = useState(false);
  const invitationsRequestIdRef = useRef(0);

  function loadInvitations(isRetry: boolean = false) {
    const requestId = ++invitationsRequestIdRef.current;
    if (isRetry) setIsRetryingInvitations(true);
    adminDirectoryService
      .listBrandInvitations()
      .then((res) => {
        if (requestId !== invitationsRequestIdRef.current) return;
        setInvitations(res.invitations);
        setHasInvitationsError(false);
      })
      .catch(() => {
        if (requestId !== invitationsRequestIdRef.current) return;
        setHasInvitationsError(true);
      })
      .finally(() => {
        if (requestId !== invitationsRequestIdRef.current) return;
        if (isRetry) setIsRetryingInvitations(false);
      });
  }

  useEffect(loadInvitations, []);

  const [revokeTarget, setRevokeTarget] = useState<AdminBrandInvitation | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);

  async function handleToggleBrandStatus(brand: AdminBrandListItem, isActive: boolean) {
    try {
      await adminDirectoryService.setBrandActiveStatus(brand.id, isActive);
      toast.success(isActive ? "Brand reactivated" : "Brand deactivated");
      loadBrands(false);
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
      loadInvitations(false);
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

        <Card elevated className="mt-3 flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by company, contact, or email..."
              className="pl-10"
            />
          </div>
        </Card>

        {hasBrandsError && !result ? (
          <div className="mt-3">
            <EmptyState
              icon={AlertCircle}
              title="Couldn't load brands"
              description="Something went wrong reaching the server. Check your connection and try again."
              actionLabel="Retry"
              onAction={() => loadBrands(true)}
              isActionLoading={isRetryingBrands}
            />
          </div>
        ) : result === null ? (
          <div className="mt-3 flex flex-col gap-2.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : result.items.length === 0 ? (
          <div className="mt-3">
            {search ? (
              <EmptyState
                icon={Building2}
                title="No brands match that search"
                description="Try a different company name, contact name, or email."
              />
            ) : (
              <EmptyState icon={Building2} title="No brands yet" description="Invite one below to get started." />
            )}
          </div>
        ) : (
          <>
            <div className="mt-3">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Company</TableHead>
                    <TableHead className="hidden sm:table-cell">Contact</TableHead>
                    <TableHead className="hidden md:table-cell">Email</TableHead>
                    <TableHead className="hidden lg:table-cell">Joined</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.items.map((brand) => (
                    <TableRow key={brand.id}>
                      <TableCell className="max-w-[10rem] truncate font-medium">{brand.companyName}</TableCell>
                      <TableCell className="hidden max-w-[10rem] truncate text-muted-foreground sm:table-cell">
                        {brand.contactName}
                      </TableCell>
                      <TableCell className="hidden max-w-[14rem] truncate text-muted-foreground md:table-cell">
                        {brand.user.email}
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                        {formatDate(brand.user.createdAt)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={brand.user.isActive ? "success" : "destructive"}>
                          {brand.user.isActive ? "Active" : "Deactivated"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <AccountStatusToggle
                          isActive={brand.user.isActive}
                          entityLabel={brand.companyName}
                          onConfirm={() => handleToggleBrandStatus(brand, !brand.user.isActive)}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="mt-3">
              <Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} />
            </div>
          </>
        )}
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Invitations</h2>
          <CreateInvitationDialog onCreated={() => loadInvitations(false)} />
        </div>
        {hasInvitationsError && !invitations ? (
          <div className="mt-3">
            <EmptyState
              icon={AlertCircle}
              title="Couldn't load invitations"
              description="Something went wrong reaching the server. Check your connection and try again."
              actionLabel="Retry"
              onAction={() => loadInvitations(true)}
              isActionLoading={isRetryingInvitations}
            />
          </div>
        ) : invitations === null ? (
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
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Company</TableHead>
                <TableHead className="hidden sm:table-cell">Contact</TableHead>
                <TableHead className="hidden md:table-cell">Email</TableHead>
                <TableHead className="hidden lg:table-cell">Invited</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invitations.map((invitation) => {
                const meta = invitationStatusMeta(invitation);
                const canRevoke = invitation.status === "PENDING" && !invitation.expired;
                return (
                  <TableRow key={invitation.id}>
                    <TableCell className="max-w-[10rem]">
                      <p className="truncate font-medium">{invitation.companyName}</p>
                      {invitation.referredByCreator && (
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          Referred by {invitation.referredByCreator.displayName}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="hidden max-w-[10rem] truncate text-muted-foreground sm:table-cell">
                      {invitation.contactName}
                    </TableCell>
                    <TableCell className="hidden max-w-[14rem] truncate text-muted-foreground md:table-cell">
                      {invitation.email}
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                      {formatDate(invitation.createdAt)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {canRevoke && (
                        <Button type="button" size="sm" variant="outline" onClick={() => setRevokeTarget(invitation)}>
                          <X className="h-3.5 w-3.5" />
                          Revoke
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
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
