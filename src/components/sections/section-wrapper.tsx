import * as React from "react";
import { cn } from "@/utils/cn";
import type { HomeSectionId } from "@/constants/sections";

interface SectionWrapperProps extends React.HTMLAttributes<HTMLElement> {
  sectionId: HomeSectionId;
  children: React.ReactNode;
}

export function SectionWrapper({ sectionId, children, className, ...props }: SectionWrapperProps) {
  return (
    <section
      id={sectionId}
      data-scroll-section
      className={cn("py-20 sm:py-28", className)}
      {...props}
    >
      {children}
    </section>
  );
}
