import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FieldError } from "@/components/shared/field-error";
import { BUDGET_RANGES, brandIntakeSchema, type BrandIntakeValues } from "@/features/campaigns/types/intake-schema";
import { campaignIntakeService } from "@/services/campaign-intake.service";
import { ApiError } from "@/services/api-client";

const FIELD_NAMES = new Set<keyof BrandIntakeValues>([
  "contactName",
  "email",
  "companyName",
  "website",
  "objective",
  "budgetRange",
  "details",
]);

// Only fields registered via `register()` have a real DOM ref RHF can
// focus — `budgetRange` is a controlled Radix Select driven by
// `watch`/`setValue`, not `register`, so it's deliberately excluded here
// rather than risking a focus call on a field with nothing to focus.
const FOCUSABLE_FIELD_ORDER: (keyof BrandIntakeValues)[] = [
  "contactName",
  "email",
  "companyName",
  "website",
  "objective",
  "details",
];

export function BrandIntakeForm({ onSuccess }: { onSuccess: (inquiryId: string) => void }) {
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    setFocus,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<BrandIntakeValues>({
    resolver: zodResolver(brandIntakeSchema),
    defaultValues: { website: "", budgetRange: "" },
  });

  async function onSubmit(values: BrandIntakeValues) {
    try {
      const { inquiry } = await campaignIntakeService.submit({
        contactName: values.contactName,
        email: values.email,
        companyName: values.companyName,
        website: values.website || undefined,
        objective: values.objective,
        budgetRange: values.budgetRange || undefined,
        details: values.details,
        honeypot: values.honeypot,
      });

      // Never fabricate a reference — if the server's response is missing
      // the one thing that proves persistence actually happened, treat it
      // as a failure, not a success.
      if (!inquiry?.id) {
        toast.error("Something went wrong", {
          description: "We couldn't confirm your submission went through. Please try again.",
        });
        return;
      }

      onSuccess(inquiry.id);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          toast.error("Too many submissions", {
            description: "Please wait a while before submitting another inquiry.",
          });
          return;
        }
        if (err.issues?.length) {
          const affectedFields = new Set<keyof BrandIntakeValues>();
          for (const issue of err.issues) {
            const field = issue.path as keyof BrandIntakeValues;
            if (FIELD_NAMES.has(field)) {
              setError(field, { message: issue.message });
              affectedFields.add(field);
            }
          }
          toast.error("Please check the highlighted fields");

          // Focus the first invalid field in form order so the error isn't
          // just a color/text change the user has to go hunting for.
          const firstFocusable = FOCUSABLE_FIELD_ORDER.find((field) => affectedFields.has(field));
          if (firstFocusable) {
            setFocus(firstFocusable);
          }
          return;
        }
        toast.error("Something went wrong", { description: err.message });
        return;
      }

      // Not an ApiError — the request never got a response at all (a
      // dropped connection, DNS failure, etc.), so it's genuinely unknown
      // whether the server received and processed it. Never claim nothing
      // was submitted; just be honest that it's unconfirmed.
      toast.error("Couldn't confirm your submission", {
        description:
          "We couldn't tell whether this went through. Check your connection, and avoid submitting again if you're not sure it was received.",
      });
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      {/* Honeypot — visually hidden, never focusable, never read aloud by a
          screen reader. A real visitor's browser never populates this; a
          populated value is silently rejected server-side. This is
          defense-in-depth only, never the actual security boundary. */}
      <div aria-hidden="true" className="absolute left-[-9999px] top-auto h-px w-px overflow-hidden">
        <Label htmlFor="brand-phone">Phone number</Label>
        <Input
          id="brand-phone"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          {...register("honeypot")}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="brand-name">Name</Label>
          <Input
            id="brand-name"
            placeholder="Jordan Lee"
            aria-invalid={!!errors.contactName}
            aria-required="true"
            aria-describedby={errors.contactName ? "brand-name-error" : undefined}
            {...register("contactName")}
          />
          <FieldError id="brand-name-error" message={errors.contactName?.message} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="brand-email">Email</Label>
          <Input
            id="brand-email"
            type="email"
            placeholder="you@company.com"
            aria-invalid={!!errors.email}
            aria-required="true"
            aria-describedby={errors.email ? "brand-email-error" : undefined}
            {...register("email")}
          />
          <FieldError id="brand-email-error" message={errors.email?.message} />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="brand-company">Company or project name</Label>
          <Input
            id="brand-company"
            placeholder="Nexora Protocol"
            aria-invalid={!!errors.companyName}
            aria-required="true"
            aria-describedby={errors.companyName ? "brand-company-error" : undefined}
            {...register("companyName")}
          />
          <FieldError id="brand-company-error" message={errors.companyName?.message} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="brand-website">Website or social link (optional)</Label>
          <Input
            id="brand-website"
            placeholder="https://yourproject.xyz"
            aria-invalid={!!errors.website}
            aria-describedby={errors.website ? "brand-website-error" : undefined}
            {...register("website")}
          />
          <FieldError id="brand-website-error" message={errors.website?.message} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-objective">Campaign objective</Label>
        <Input
          id="brand-objective"
          placeholder="Grow mainnet liquidity ahead of our token launch"
          aria-invalid={!!errors.objective}
          aria-required="true"
          aria-describedby={errors.objective ? "brand-objective-error" : undefined}
          {...register("objective")}
        />
        <FieldError id="brand-objective-error" message={errors.objective?.message} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-budget">Budget range (optional)</Label>
        <Select value={watch("budgetRange")} onValueChange={(v) => setValue("budgetRange", v as BrandIntakeValues["budgetRange"], { shouldValidate: true })}>
          <SelectTrigger
            id="brand-budget"
            aria-invalid={!!errors.budgetRange}
            aria-describedby={errors.budgetRange ? "brand-budget-error" : undefined}
          >
            <SelectValue placeholder="Select a budget range" />
          </SelectTrigger>
          <SelectContent>
            {BUDGET_RANGES.map((range) => (
              <SelectItem key={range} value={range}>
                {range}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError id="brand-budget-error" message={errors.budgetRange?.message} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-details">Description and requirements</Label>
        <Textarea
          id="brand-details"
          placeholder="What should creators cover? Any platform or format requirements?"
          aria-invalid={!!errors.details}
          aria-required="true"
          aria-describedby={errors.details ? "brand-details-error" : undefined}
          {...register("details")}
        />
        <FieldError id="brand-details-error" message={errors.details?.message} />
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        Submitting this form sends your information to Creator League, where it's stored for
        review by authorized Admins. This does not create a Brand account or Campaign, and we
        don't currently guarantee a response timeframe.
      </p>

      <Button type="submit" size="lg" disabled={isSubmitting} className="mt-2">
        {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
        Send request
      </Button>
    </form>
  );
}
