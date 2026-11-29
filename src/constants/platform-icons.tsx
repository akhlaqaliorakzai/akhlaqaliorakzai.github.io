import { AtSign, Instagram, MessagesSquare, Music2, Waves, Youtube } from "lucide-react";
import type { Platform } from "@/types";

export const PLATFORM_ICONS: Record<Platform, typeof AtSign> = {
  X: AtSign,
  YouTube: Youtube,
  TikTok: Music2,
  Instagram: Instagram,
  Farcaster: Waves,
  Discord: MessagesSquare,
};
