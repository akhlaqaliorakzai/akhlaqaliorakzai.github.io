import { Sparkles } from "lucide-react";
import { Container } from "@/components/shared/container";
import { ROUTES } from "@/constants/routes";
import { HOME_SECTIONS } from "@/constants/sections";
import { useSectionNav } from "@/hooks/use-section-nav";
import type { NavTarget } from "@/constants/navigation";

interface FooterLink {
  label: string;
  target: NavTarget;
}

const PRODUCT_LINKS: FooterLink[] = [
  { label: "Projects", target: { type: "route", path: ROUTES.projects } },
  { label: "Creators", target: { type: "route", path: ROUTES.creators } },
  { label: "Tracking", target: { type: "route", path: ROUTES.tracking } },
  { label: "Pricing", target: { type: "section", sectionId: HOME_SECTIONS.pricing } },
];

const COMPANY_LINKS: FooterLink[] = [
  { label: "How it works", target: { type: "section", sectionId: HOME_SECTIONS.howItWorks } },
  { label: "FAQ", target: { type: "section", sectionId: HOME_SECTIONS.faq } },
  { label: "Start a campaign", target: { type: "route", path: ROUTES.startCampaign } },
];

function FooterColumn({ title, links }: { title: string; links: FooterLink[] }) {
  const navigateToTarget = useSectionNav();
  return (
    <div className="flex flex-col gap-3">
      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </span>
      <ul className="flex flex-col gap-2.5">
        {links.map((link) => (
          <li key={link.label}>
            <button
              type="button"
              onClick={() => navigateToTarget(link.target)}
              className="cursor-pointer text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              {link.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Footer() {
  const navigateToTarget = useSectionNav();

  return (
    <footer className="border-t border-border-subtle">
      <Container className="grid gap-8 py-10 sm:grid-cols-2 sm:py-12 lg:grid-cols-4">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <button
            type="button"
            onClick={() => navigateToTarget({ type: "home-top" })}
            className="flex w-fit cursor-pointer items-center gap-2 text-base font-semibold tracking-tight"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-accent-violet to-accent-fuchsia">
              <Sparkles className="h-4 w-4 text-white" />
            </span>
            Creator League
          </button>
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            The workspace brands and creators use to go from brief to onchain payout, without the
            spreadsheets, DMs, and wallet screenshots.
          </p>
        </div>

        <FooterColumn title="Product" links={PRODUCT_LINKS} />
        <FooterColumn title="Company" links={COMPANY_LINKS} />
      </Container>

      <Container className="flex flex-col gap-2 border-t border-border-subtle py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <span>© 2026 Creator League. All rights reserved.</span>
        <span>Built for brands and creators who'd rather ship than chase invoices.</span>
      </Container>
    </footer>
  );
}
