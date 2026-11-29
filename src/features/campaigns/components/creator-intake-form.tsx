import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AUDIENCE_SIZES,
  CONTENT_CATEGORIES,
  creatorIntakeSchema,
  type CreatorIntakeValues,
} from "@/features/campaigns/types/intake-schema";
import { campaignIntakeService } from "@/services/campaign-intake.service";

export function CreatorIntakeForm({ onSuccess }: { onSuccess: (referenceId: string) => void }) {
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CreatorIntakeValues>({
    resolver: zodResolver(creatorIntakeSchema),
    defaultValues: { role: "creator" },
  });

  async function onSubmit(values: CreatorIntakeValues) {
    try {
      const result = await campaignIntakeService.submit(values);
      onSuccess(result.referenceId);
      toast.success("Request sent", { description: "You'll get a spot in the next league intake." });
    } catch {
      toast.error("Something went wrong", { description: "Please try submitting again." });
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="creator-name">Name</Label>
          <Input id="creator-name" placeholder="Jordan Lee" aria-invalid={!!errors.name} {...register("name")} />
          {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="creator-email">Email</Label>
          <Input id="creator-email" type="email" placeholder="you@email.com" aria-invalid={!!errors.email} {...register("email")} />
          {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="creator-profile">Social profile URL</Label>
        <Input
          id="creator-profile"
          placeholder="https://x.com/yourhandle"
          aria-invalid={!!errors.profileUrl}
          {...register("profileUrl")}
        />
        {errors.profileUrl && <p className="text-xs text-destructive">{errors.profileUrl.message}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="creator-category">Content category</Label>
          <Select value={watch("category")} onValueChange={(v) => setValue("category", v as CreatorIntakeValues["category"], { shouldValidate: true })}>
            <SelectTrigger id="creator-category" aria-invalid={!!errors.category}>
              <SelectValue placeholder="Select a category" />
            </SelectTrigger>
            <SelectContent>
              {CONTENT_CATEGORIES.map((category) => (
                <SelectItem key={category} value={category}>
                  {category}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.category && <p className="text-xs text-destructive">{errors.category.message}</p>}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="creator-audience">Audience size</Label>
          <Select value={watch("audienceSize")} onValueChange={(v) => setValue("audienceSize", v as CreatorIntakeValues["audienceSize"], { shouldValidate: true })}>
            <SelectTrigger id="creator-audience" aria-invalid={!!errors.audienceSize}>
              <SelectValue placeholder="Select a range" />
            </SelectTrigger>
            <SelectContent>
              {AUDIENCE_SIZES.map((size) => (
                <SelectItem key={size} value={size}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.audienceSize && <p className="text-xs text-destructive">{errors.audienceSize.message}</p>}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="creator-details">Additional information</Label>
        <Textarea
          id="creator-details"
          placeholder="Notable campaigns, content style, or anything else worth knowing"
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
