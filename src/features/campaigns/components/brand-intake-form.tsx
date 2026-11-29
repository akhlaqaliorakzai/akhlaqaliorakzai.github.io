import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BUDGET_RANGES, brandIntakeSchema, type BrandIntakeValues } from "@/features/campaigns/types/intake-schema";
import { campaignIntakeService } from "@/services/campaign-intake.service";

export function BrandIntakeForm({ onSuccess }: { onSuccess: (referenceId: string) => void }) {
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<BrandIntakeValues>({
    resolver: zodResolver(brandIntakeSchema),
    defaultValues: { role: "brand" },
  });

  async function onSubmit(values: BrandIntakeValues) {
    try {
      const result = await campaignIntakeService.submit(values);
      onSuccess(result.referenceId);
      toast.success("Request sent", { description: "Your team will receive a lineup proposal shortly." });
    } catch {
      toast.error("Something went wrong", { description: "Please try submitting again." });
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="brand-name">Name</Label>
          <Input id="brand-name" placeholder="Jordan Lee" aria-invalid={!!errors.name} {...register("name")} />
          {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="brand-email">Email</Label>
          <Input id="brand-email" type="email" placeholder="you@company.com" aria-invalid={!!errors.email} {...register("email")} />
          {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="brand-company">Company or project name</Label>
          <Input id="brand-company" placeholder="Nexora Protocol" aria-invalid={!!errors.company} {...register("company")} />
          {errors.company && <p className="text-xs text-destructive">{errors.company.message}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="brand-website">Website or social link</Label>
          <Input id="brand-website" placeholder="https://yourproject.xyz" aria-invalid={!!errors.website} {...register("website")} />
          {errors.website && <p className="text-xs text-destructive">{errors.website.message}</p>}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-objective">Campaign objective</Label>
        <Input
          id="brand-objective"
          placeholder="Grow mainnet liquidity ahead of our token launch"
          aria-invalid={!!errors.objective}
          {...register("objective")}
        />
        {errors.objective && <p className="text-xs text-destructive">{errors.objective.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-budget">Budget range</Label>
        <Select value={watch("budgetRange")} onValueChange={(v) => setValue("budgetRange", v as BrandIntakeValues["budgetRange"], { shouldValidate: true })}>
          <SelectTrigger id="brand-budget" aria-invalid={!!errors.budgetRange}>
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
        {errors.budgetRange && <p className="text-xs text-destructive">{errors.budgetRange.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-details">Description and requirements</Label>
        <Textarea
          id="brand-details"
          placeholder="What should creators cover? Any platform or format requirements?"
          aria-invalid={!!errors.details}
          {...register("details")}
        />
        {errors.details && <p className="text-xs text-destructive">{errors.details.message}</p>}
      </div>

      <Button type="submit" size="lg" disabled={isSubmitting} className="mt-2">
        {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
        Send request
      </Button>
    </form>
  );
}
