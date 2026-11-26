// Judge the resulting deck, excluding the slot being replaced. Support has no realm.
export function realmConflict(characters, candidate, targetIndex, lookup) {
  if (candidate?.kind !== 'character' || !candidate.realm) return false;
  const realms = new Set(characters.filter((_, index) => index !== targetIndex)
    .map(slot => lookup(slot.id)?.realm).filter(Boolean));
  realms.add(candidate.realm);
  return realms.size > 2;
}
