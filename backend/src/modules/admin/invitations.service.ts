import { prisma } from "../../db/prisma.js";
import { generateRawToken, hashToken } from "../../utils/tokens.js";
import { hashPassword } from "../../utils/password.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";
import type { CreateBrandInvitationInput } from "./invitations.schemas.js";
import { toSafeUser, type SafeUser } from "../auth/auth.service.js";

const INVITATION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export async function createBrandInvitation(adminUserId: string, input: CreateBrandInvitationInput) {
  if (input.referredByCreatorId) {
    const referrer = await prisma.creatorProfile.findUnique({ where: { id: input.referredByCreatorId } });
    if (!referrer) throw new HttpError(400, "Selected referring creator does not exist.");
  }

  const rawToken = generateRawToken();
  const tokenHash = hashToken(rawToken);

  const invitation = await prisma.brandInvitation.create({
    data: {
      email: input.email,
      companyName: input.companyName,
      contactName: input.contactName,
      tokenHash,
      expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
      invitedByUserId: adminUserId,
      referredByCreatorId: input.referredByCreatorId,
    },
  });

  await writeAuditLog({
    actorUserId: adminUserId,
    action: "BRAND_INVITATION_CREATED",
    targetType: "BrandInvitation",
    targetId: invitation.id,
    metadata: { email: input.email, companyName: input.companyName, referredByCreatorId: input.referredByCreatorId },
  });

  // The raw token is returned exactly once, here. It is never logged and
  // never stored anywhere — only its hash persists. Since no paid email
  // service is in scope, the admin is responsible for delivering this link
  // to the brand representative manually (see docs for this phase).
  return { invitation, rawToken };
}

export async function listBrandInvitations() {
  return prisma.brandInvitation.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      companyName: true,
      contactName: true,
      status: true,
      expiresAt: true,
      acceptedAt: true,
      createdAt: true,
      referredByCreatorId: true,
      referredByCreator: { select: { id: true, displayName: true } },
      // tokenHash intentionally excluded — never returned by any endpoint.
    },
  });
}

async function findValidInvitationByToken(rawToken: string) {
  const tokenHash = hashToken(rawToken);
  const invitation = await prisma.brandInvitation.findUnique({ where: { tokenHash } });

  if (!invitation) return null;
  if (invitation.status !== "PENDING") return null;
  if (invitation.expiresAt.getTime() < Date.now()) return null;

  return invitation;
}

export async function getInvitationPreview(rawToken: string) {
  const invitation = await findValidInvitationByToken(rawToken);
  if (!invitation) {
    throw new HttpError(400, "This invitation link is invalid or has expired.");
  }
  return {
    email: invitation.email,
    companyName: invitation.companyName,
    contactName: invitation.contactName,
  };
}

export async function acceptBrandInvitation(rawToken: string, password: string): Promise<SafeUser> {
  const invitation = await findValidInvitationByToken(rawToken);
  if (!invitation) {
    throw new HttpError(400, "This invitation link is invalid or has expired.");
  }

  const existingUser = await prisma.user.findUnique({ where: { email: invitation.email } });
  if (existingUser) {
    throw new HttpError(409, "An account with this email already exists.");
  }

  const passwordHash = await hashPassword(password);

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        email: invitation.email,
        passwordHash,
        role: "BRAND",
        brandProfile: {
          create: {
            companyName: invitation.companyName,
            contactName: invitation.contactName,
            referredByCreatorId: invitation.referredByCreatorId,
          },
        },
      },
    });

    await tx.brandInvitation.update({
      where: { id: invitation.id },
      data: { status: "ACCEPTED", acceptedAt: new Date() },
    });

    return created;
  });

  await writeAuditLog({
    actorUserId: user.id,
    action: "BRAND_INVITATION_ACCEPTED",
    targetType: "BrandInvitation",
    targetId: invitation.id,
  });

  return toSafeUser(user);
}
