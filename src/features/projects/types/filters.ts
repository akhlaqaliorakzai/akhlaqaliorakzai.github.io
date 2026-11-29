export type ProjectSort = "featured" | "deadline" | "reward-high" | "reward-low" | "newest";

export const PROJECT_SORT_OPTIONS: { value: ProjectSort; label: string }[] = [
  { value: "featured", label: "Featured first" },
  { value: "deadline", label: "Deadline: soonest" },
  { value: "reward-high", label: "Reward pool: high to low" },
  { value: "reward-low", label: "Reward pool: low to high" },
  { value: "newest", label: "Newest" },
];
