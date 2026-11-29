const GRADIENT_PALETTE = [
  "from-violet-500 to-fuchsia-500",
  "from-blue-500 to-violet-500",
  "from-fuchsia-500 to-pink-500",
  "from-cyan-500 to-blue-500",
  "from-indigo-500 to-purple-500",
  "from-purple-500 to-pink-500",
  "from-blue-500 to-cyan-400",
  "from-pink-500 to-rose-400",
] as const;

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function gradientFromSeed(seed: string): string {
  return GRADIENT_PALETTE[hashString(seed) % GRADIENT_PALETTE.length];
}
