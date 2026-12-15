import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/services/api-client";
import { creatorProfileService } from "@/services/creator-profile.service";
import type { CreatorProfileDetail } from "@/types/social";
import { profileEditSchema, type ProfileEditFormValues } from "@/features/social/types/profile-edit-schema";

interface ProfileEditFormProps {
  profile: CreatorProfileDetail;
  onSaved: (profile: CreatorProfileDetail, profileCompleteness?: number) => void;
}

export function ProfileEditForm({ profile, onSaved }: ProfileEditFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileEditFormValues>({
    resolver: zodResolver(profileEditSchema),
    defaultValues: {
      displayName: profile.displayName,
      countryRegion: profile.countryRegion ?? "",
      bio: profile.bio,
    },
  });

  useEffect(() => {
    reset({ displayName: profile.displayName, countryRegion: profile.countryRegion ?? "", bio: profile.bio });
  }, [profile, reset]);

  async function onSubmit(values: ProfileEditFormValues) {
    try {
      const { profile: updated, profileCompleteness } = await creatorProfileService.updateMe(values);
      onSaved(updated, profileCompleteness);
      toast.success("Profile updated");
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't save your profile.";
      toast.error("Couldn't save your profile", { description: message });
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="profile-name">Name</Label>
        <Input id="profile-name" aria-invalid={!!errors.displayName} {...register("displayName")} />
        {errors.displayName && <p className="text-xs text-destructive">{errors.displayName.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="profile-country">Country / region</Label>
        <Input
          id="profile-country"
          placeholder="e.g. Canada"
          aria-invalid={!!errors.countryRegion}
          {...register("countryRegion")}
        />
        {errors.countryRegion && <p className="text-xs text-destructive">{errors.countryRegion.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="profile-bio">Bio</Label>
        <Textarea id="profile-bio" rows={3} aria-invalid={!!errors.bio} {...register("bio")} />
        {errors.bio && <p className="text-xs text-destructive">{errors.bio.message}</p>}
      </div>

      <Button type="submit" size="md" disabled={isSubmitting} className="w-fit">
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        Save changes
      </Button>
    </form>
  );
}
