// Stable sort retains the published order within a rarity; newly appended items follow it.
export function compareWheels(a, b) {
  const rank = {SSR:0, SR:1, R:2, N:3};
  return (rank[a.rarity] ?? 4) - (rank[b.rarity] ?? 4);
}
