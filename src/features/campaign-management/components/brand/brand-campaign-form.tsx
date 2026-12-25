import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PlatformMultiToggle } from "../platform-multi-toggle";
import { arrayToLines, linesToArray } from "../../types/campaign-form-schema";
import { brandCampaignFormSchema, type BrandCampaignFormValues } from "../../types/brand-campaign-form-schema";
import type { Campaign } from "@/types/campaign-management";
import type { CreateBrandCampaignPayload, UpdateBrandCampaignPayload } from "@/services/brand-campaigns.service";

interface BrandCampaignFormProps {
  mode: "create" | "edit";
  initialCampaign?: Campaign;
  isSubmitting: boolean;
  onSubmit: (payload: CreateBrandCampaignPayload | UpdateBrandCampaignPayload) => void;
  submitLabel: string;
}

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export function BrandCampaignForm({ initialCampaign, isSubmitting, onSubmit, submitLabel }: BrandCampaignFormProps) {
  const [targetPlatformsState, setTargetPlatformsState] = useState(initialCampaign?.targetPlatforms ?? []);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<BrandCampaignFormValues>({
    resolver: zodResolver(brandCampaignFormSchema),
    defaultValues: initialCampaign
      ? {
          title: initialCampaign.title,
          description: initialCampaign.description ?? "",
          objective: initialCampaign.objective ?? "",
          startDate: toDateInputValue(initialCampaign.startDate),
          endDate: toDateInputValue(initialCampaign.endDate),
          applicationDeadline: toDateInputValue(initialCampaign.applicationDeadline),
          requirements: arrayToLines(initialCampaign.requirements),
          eligibilityCriteria: arrayToLines(initialCampaign.eligibilityCriteria),
          targetPlatforms: initialCampaign.targetPlatforms,
          deliverableSummary: initialCampaign.deliverableSummary ?? "",
          referenceLinks: arrayToLines(initialCampaign.referenceLinks),
          budgetAmount: initialCampaign.budgetAmount ? String(initialCampaign.budgetAmount) : "",
          currency: initialCampaign.currency,
          participantLimit: initialCampaign.participantLimit ? String(initialCampaign.participantLimit) : "",
          submissionInstructions: initialCampaign.submissionInstructions ?? "",
        }
      : { targetPlatforms: [], currency: "USD" },
  });

  function handleFormSubmit(values: BrandCampaignFormValues) {
    const payload: CreateBrandCampaignPayload | UpdateBrandCampaignPayload = {
      title: values.title,
      description: values.description || null,
      objective: values.objective || null,
      startDate: values.startDate || null,
      endDate: values.endDate || null,
      applicationDeadline: values.applicationDeadline || null,
      requirements: linesToArray(values.requirements),
      eligibilityCriteria: linesToArray(values.eligibilityCriteria),
      targetPlatforms: values.targetPlatforms,
      deliverableSummary: values.deliverableSummary || null,
      referenceLinks: linesToArray(values.referenceLinks),
      budgetAmount: values.budgetAmount ? Number(values.budgetAmount) : null,
      currency: values.currency,
      participantLimit: values.participantLimit ? Number(values.participantLimit) : null,
      submissionInstructions: values.submissionInstructions || null,
    };
    onSubmit(payload);
  }

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-campaign-title">Title</Label>
        <Input id="brand-campaign-title" aria-invalid={!!errors.title} {...register("title")} />
        {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-campaign-description">Description</Label>
        <Textarea
          id="brand-campaign-description"
          rows={4}
          aria-invalid={!!errors.description}
          {...register("description")}
        />
        {errors.description && <p className="text-xs text-destructive">{errors.description.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-campaign-objective">Objective</Label>
        <Textarea id="brand-campaign-objective" rows={2} aria-invalid={!!errors.objective} {...register("objective")} />
        {errors.objective && <p className="text-xs text-destructive">{errors.objective.message}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="brand-campaign-start">Start date</Label>
          <Input id="brand-campaign-start" type="date" {...register("startDate")} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="brand-campaign-end">End date</Label>
          <Input id="brand-campaign-end" type="date" aria-invalid={!!errors.endDate} {...register("endDate")} />
          {errors.endDate && <p className="text-xs text-destructive">{errors.endDate.message}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="brand-campaign-deadline">Application deadline</Label>
          <Input id="brand-campaign-deadline" type="date" {...register("applicationDeadline")} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-campaign-requirements">Requirements (one per line)</Label>
        <Textarea id="brand-campaign-requirements" rows={3} {...register("requirements")} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-campaign-eligibility">Eligibility criteria (one per line)</Label>
        <Textarea id="brand-campaign-eligibility" rows={3} {...register("eligibilityCriteria")} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Target platforms</Label>
        <PlatformMultiToggle
          value={targetPlatformsState}
          onChange={(next) => {
            setTargetPlatformsState(next);
            setValue("targetPlatforms", next);
          }}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-campaign-deliverable-summary">Deliverable summary</Label>
        <Textarea id="brand-campaign-deliverable-summary" rows={2} {...register("deliverableSummary")} />
        <p className="text-xs text-muted-foreground">
          A short overview. Individual deliverables (with due dates) are managed from this campaign's detail page.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-campaign-reference-links">Reference links (one per line)</Label>
        <Textarea id="brand-campaign-reference-links" rows={2} {...register("referenceLinks")} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="brand-campaign-budget">Planned budget</Label>
          <Input id="brand-campaign-budget" type="number" min={0} {...register("budgetAmount")} />
          <p className="text-xs text-muted-foreground">Informational only — not a payment record.</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="brand-campaign-currency">Currency</Label>
          <Input id="brand-campaign-currency" maxLength={3} {...register("currency")} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="brand-campaign-participant-limit">Participant limit</Label>
          <Input id="brand-campaign-participant-limit" type="number" min={1} {...register("participantLimit")} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-campaign-submission-instructions">Submission instructions</Label>
        <Textarea id="brand-campaign-submission-instructions" rows={3} {...register("submissionInstructions")} />
      </div>

      <Button type="submit" size="lg" disabled={isSubmitting} className="mt-2 w-fit">
        {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
        {submitLabel}
      </Button>
    </form>
  );
}
