import { useMemo, useState } from "react";
import { Container } from "@/components/shared/container";
import { SectionWrapper } from "@/components/sections/section-wrapper";
import { SectionHeading } from "@/components/shared/section-heading";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FaqAccordion } from "@/features/faq/components/faq-accordion";
import { HOME_SECTIONS } from "@/constants/sections";
import { FAQ_ITEMS } from "@/data/faq";
import type { FaqCategory } from "@/types";

const CATEGORIES: Array<FaqCategory | "All"> = ["All", "Creators", "Brands", "Payments", "Platform"];

export function FaqSection() {
  const [category, setCategory] = useState<FaqCategory | "All">("All");

  const items = useMemo(
    () => (category === "All" ? FAQ_ITEMS : FAQ_ITEMS.filter((item) => item.category === category)),
    [category],
  );

  return (
    <SectionWrapper sectionId={HOME_SECTIONS.faq} className="bg-surface/40">
      <Container className="max-w-4xl">
        <SectionHeading
          align="center"
          eyebrow="Questions"
          title="Everything you were about to ask"
          description="Can't find what you need? The Start a Campaign form is the best starting point for brand questions."
        />

        <Tabs value={category} onValueChange={(value) => setCategory(value as FaqCategory | "All")} className="mt-6 flex flex-col items-center gap-6 sm:mt-8">
          <div className="flex w-full justify-start overflow-x-auto sm:justify-center">
            <TabsList className="shrink-0">
              {CATEGORIES.map((cat) => (
                <TabsTrigger key={cat} value={cat}>
                  {cat}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <div className="w-full">
            <FaqAccordion items={items} />
          </div>
        </Tabs>
      </Container>
    </SectionWrapper>
  );
}
