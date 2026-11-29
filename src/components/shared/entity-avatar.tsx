import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/utils/cn";
import { gradientFromSeed } from "@/utils/color";
import { initials } from "@/utils/format";

interface EntityAvatarProps {
  name: string;
  imageUrl?: string;
  className?: string;
  size?: "sm" | "md" | "lg" | "xl";
}

const SIZE_MAP: Record<NonNullable<EntityAvatarProps["size"]>, string> = {
  sm: "h-8 w-8 text-[10px]",
  md: "h-10 w-10 text-xs",
  lg: "h-14 w-14 text-base",
  xl: "h-20 w-20 text-xl",
};

export function EntityAvatar({ name, imageUrl, className, size = "md" }: EntityAvatarProps) {
  return (
    <Avatar className={cn(SIZE_MAP[size], className)}>
      {imageUrl && <AvatarImage src={imageUrl} alt={name} />}
      <AvatarFallback
        className={cn("bg-gradient-to-br font-semibold", gradientFromSeed(name))}
      >
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
