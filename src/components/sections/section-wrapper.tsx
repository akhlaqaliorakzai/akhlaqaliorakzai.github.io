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
      className={cn("py-10 sm:py-16 lg:py-20", className)}
      {...props}
    >
      {children}
    </section>
  );
}
