import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/services/api-client";
import { brandProfileService, type BrandProfile } from "@/services/brand-profile.service";
import { brandProfileSchema, type BrandProfileFormValues } from "@/features/brand/types/profile-schema";

interface BrandProfileFormProps {
  profile: BrandProfile;
  onSaved: (profile: BrandProfile) => void;
}

export function BrandProfileForm({ profile, onSaved }: BrandProfileFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<BrandProfileFormValues>({
    resolver: zodResolver(brandProfileSchema),
    defaultValues: {
      companyName: profile.companyName,
      contactName: profile.contactName,
      websiteUrl: profile.websiteUrl ?? "",
    },
  });

  useEffect(() => {
    reset({
      companyName: profile.companyName,
      contactName: profile.contactName,
      websiteUrl: profile.websiteUrl ?? "",
    });
  }, [profile, reset]);

  async function onSubmit(values: BrandProfileFormValues) {
    try {
      const updated = await brandProfileService.updateMe(values);
      onSaved(updated);
      toast.success("Profile updated");
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't save your profile.";
      toast.error("Couldn't save your profile", { description: message });
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-profile-company">Company name</Label>
        <Input id="brand-profile-company" aria-invalid={!!errors.companyName} {...register("companyName")} />
        {errors.companyName && <p className="text-xs text-destructive">{errors.companyName.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-profile-contact">Contact name</Label>
        <Input id="brand-profile-contact" aria-invalid={!!errors.contactName} {...register("contactName")} />
        {errors.contactName && <p className="text-xs text-destructive">{errors.contactName.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="brand-profile-website">Website</Label>
        <Input
          id="brand-profile-website"
          placeholder="https://yourcompany.com"
          aria-invalid={!!errors.websiteUrl}
          {...register("websiteUrl")}
        />
        {errors.websiteUrl && <p className="text-xs text-destructive">{errors.websiteUrl.message}</p>}
      </div>

      <Button type="submit" size="md" disabled={isSubmitting} className="w-fit">
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        Save changes
      </Button>
    </form>
  );
}
