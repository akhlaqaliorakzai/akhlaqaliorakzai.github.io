import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PlatformMultiToggle } from "./platform-multi-toggle";
import {
  arrayToLines,
  campaignFormSchema,
  linesToArray,
  type CampaignFormValues,
} from "../types/campaign-form-schema";
import { adminDirectoryService, type AdminBrandListItem } from "@/services/admin-directory.service";
import type { Campaign } from "@/types/campaign-management";
import type { CreateCampaignPayload, UpdateCampaignPayload } from "@/services/admin-campaigns.service";

interface CampaignFormProps {
  mode: "create" | "edit";
  initialCampaign?: Campaign;
  isSubmitting: boolean;
  onSubmit: (payload: CreateCampaignPayload | UpdateCampaignPayload) => void;
  submitLabel: string;
}

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export function CampaignForm({ mode, initialCampaign, isSubmitting, onSubmit, submitLabel }: CampaignFormProps) {
  const [brands, setBrands] = useState<AdminBrandListItem[] | null>(null);
  const [initialStatus, setInitialStatus] = useState<"DRAFT" | "ACTIVE">("DRAFT");

  useEffect(() => {
    if (mode === "create") {
      adminDirectoryService.listBrands().then((res) => setBrands(res.brands));
    }
  }, [mode]);

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CampaignFormValues>({
    resolver: zodResolver(campaignFormSchema),
    defaultValues: initialCampaign
      ? {
          brandId: initialCampaign.brandId,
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
          requiresBrandApproval: initialCampaign.requiresBrandApproval,
        }
      : { targetPlatforms: [], currency: "USD", requiresBrandApproval: false },
  });

  function handleFormSubmit(values: CampaignFormValues) {
    const payload: CreateCampaignPayload | UpdateCampaignPayload = {
      ...(mode === "create" ? { brandId: values.brandId, status: initialStatus } : {}),
      title: values.title,
      description: values.description,
      objective: values.objective,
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
      requiresBrandApproval: values.requiresBrandApproval,
    };
    onSubmit(payload);
  }

  const targetPlatforms = watch("targetPlatforms");

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="flex flex-col gap-6">
      {mode === "create" && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="campaign-brand">Brand</Label>
          <Controller
            control={control}
            name="brandId"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="campaign-brand" aria-invalid={!!errors.brandId}>
                  <SelectValue placeholder={brands ? "Select a brand" : "Loading brands..."} />
                </SelectTrigger>
                <SelectContent>
                  {brands?.map((brand) => (
                    <SelectItem key={brand.id} value={brand.id}>
                      {brand.companyName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.brandId && <p className="text-xs text-destructive">{errors.brandId.message}</p>}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="campaign-title">Title</Label>
        <Input id="campaign-title" aria-invalid={!!errors.title} {...register("title")} />
        {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="campaign-description">Description</Label>
        <Textarea id="campaign-description" rows={4} aria-invalid={!!errors.description} {...register("description")} />
        {errors.description && <p className="text-xs text-destructive">{errors.description.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="campaign-objective">Objective</Label>
        <Textarea id="campaign-objective" rows={2} aria-invalid={!!errors.objective} {...register("objective")} />
        {errors.objective && <p className="text-xs text-destructive">{errors.objective.message}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="campaign-start">Start date</Label>
          <Input id="campaign-start" type="date" {...register("startDate")} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="campaign-end">End date</Label>
          <Input id="campaign-end" type="date" aria-invalid={!!errors.endDate} {...register("endDate")} />
          {errors.endDate && <p className="text-xs text-destructive">{errors.endDate.message}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="campaign-deadline">Application deadline</Label>
          <Input id="campaign-deadline" type="date" {...register("applicationDeadline")} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="campaign-requirements">Requirements (one per line)</Label>
        <Textarea id="campaign-requirements" rows={3} {...register("requirements")} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="campaign-eligibility">Eligibility criteria (one per line)</Label>
        <Textarea id="campaign-eligibility" rows={3} {...register("eligibilityCriteria")} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Target platforms</Label>
        <PlatformMultiToggle value={targetPlatforms} onChange={(next) => setValue("targetPlatforms", next)} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="campaign-deliverable-summary">Deliverable summary</Label>
        <Textarea id="campaign-deliverable-summary" rows={2} {...register("deliverableSummary")} />
        <p className="text-xs text-muted-foreground">
          A short overview shown to creators. Individual deliverables with due dates are managed from the campaign
          detail page after it's created.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="campaign-reference-links">Reference links (one per line)</Label>
        <Textarea id="campaign-reference-links" rows={2} {...register("referenceLinks")} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="campaign-budget">Budget amount</Label>
          <Input id="campaign-budget" type="number" min={0} {...register("budgetAmount")} />
          <p className="text-xs text-muted-foreground">Informational only — not a payment record.</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="campaign-currency">Currency</Label>
          <Input id="campaign-currency" maxLength={3} {...register("currency")} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="campaign-participant-limit">Participant limit</Label>
          <Input id="campaign-participant-limit" type="number" min={1} {...register("participantLimit")} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="campaign-submission-instructions">Submission instructions</Label>
        <Textarea id="campaign-submission-instructions" rows={3} {...register("submissionInstructions")} />
      </div>

      <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-accent-violet" {...register("requiresBrandApproval")} />
        Requires brand approval before a submission counts as approved
      </label>

      {mode === "create" && (
        <div className="flex flex-col gap-1.5">
          <Label>Initial status</Label>
          <div className="flex gap-2">
            {(["DRAFT", "ACTIVE"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setInitialStatus(status)}
                className={`cursor-pointer rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${
                  initialStatus === status
                    ? "border-transparent bg-gradient-to-r from-accent-violet to-accent-fuchsia text-white"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {status === "DRAFT" ? "Save as draft" : "Publish immediately"}
              </button>
            ))}
          </div>
        </div>
      )}

      <Button type="submit" size="lg" disabled={isSubmitting} className="mt-2 w-fit">
        {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
        {submitLabel}
      </Button>
    </form>
  );
}
