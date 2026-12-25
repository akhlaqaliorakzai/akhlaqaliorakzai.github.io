import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import { sessionMiddleware } from "./middleware/session.js";
import { csrfBootstrap, requireCsrf } from "./middleware/csrf.js";
import { errorHandler } from "./middleware/error-handler.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { creatorsRouter } from "./modules/creators/creators.routes.js";
import { brandsRouter } from "./modules/brands/brands.routes.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { adminCampaignsRouter } from "./modules/campaigns/admin-campaigns.routes.js";
import { creatorCampaignsRouter } from "./modules/campaigns/creator-campaigns.routes.js";
import { brandCampaignsRouter } from "./modules/campaigns/brand-campaigns.routes.js";
import { adminSocialMetricsRouter } from "./modules/social/admin-social-metrics.routes.js";
import { adminReferralsRouter } from "./modules/referrals/admin-referrals.routes.js";
import { adminWalletsRouter } from "./modules/wallets/admin-wallets.routes.js";
import { adminPaymentsRouter } from "./modules/payments/admin-payments.routes.js";
import { notificationsRouter } from "./modules/notifications/notifications.routes.js";
import { adminBillingRouter } from "./modules/billing/admin-billing.routes.js";
import { brandBillingRouter } from "./modules/billing/brand-billing.routes.js";
import { campaignInquiriesRouter } from "./modules/campaign-inquiries/campaign-inquiries.routes.js";
import { adminCampaignInquiriesRouter } from "./modules/campaign-inquiries/admin-campaign-inquiries.routes.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);

  app.use(
    cors({
      origin: env.FRONTEND_ORIGIN,
      credentials: true,
    }),
  );
  app.use(express.json());
  app.use(cookieParser());
  app.use(sessionMiddleware);
  app.use(csrfBootstrap);
  app.use(requireCsrf);

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/creators", creatorsRouter);
  app.use("/api/creators/campaigns", creatorCampaignsRouter);
  app.use("/api/brands", brandsRouter);
  app.use("/api/brands/campaigns", brandCampaignsRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/admin/campaigns", adminCampaignsRouter);
  app.use("/api/admin/social-metrics", adminSocialMetricsRouter);
  app.use("/api/admin/referrals", adminReferralsRouter);
  app.use("/api/admin/wallets", adminWalletsRouter);
  app.use("/api/admin/payments", adminPaymentsRouter);
  app.use("/api/admin/billing", adminBillingRouter);
  app.use("/api/brands/billing", brandBillingRouter);
  app.use("/api/notifications", notificationsRouter);
  app.use("/api/campaign-inquiries", campaignInquiriesRouter);
  app.use("/api/admin/campaign-inquiries", adminCampaignInquiriesRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found." });
  });

  app.use(errorHandler);

  return app;
}
