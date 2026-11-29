import { useCallback } from "react";
import { useLocalStorage } from "@/hooks/use-local-storage";

const STORAGE_KEY = "creator-league:shortlist";

export function useShortlist() {
  const [shortlist, setShortlist] = useLocalStorage<string[]>(STORAGE_KEY, []);

  const isShortlisted = useCallback(
    (creatorSlug: string) => shortlist.includes(creatorSlug),
    [shortlist],
  );

  const toggle = useCallback(
    (creatorSlug: string) => {
      setShortlist((prev) =>
        prev.includes(creatorSlug)
          ? prev.filter((slug) => slug !== creatorSlug)
          : [...prev, creatorSlug],
      );
    },
    [setShortlist],
  );

  return { shortlist, isShortlisted, toggle };
}
