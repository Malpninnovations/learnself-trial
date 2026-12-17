/** Two initials from a name, skipping titles like "Dr." (used for avatars). */
export function initials(name: string) {
  const parts = name.replace(/\b(dr|mr|mrs|ms|prof)\.?\s+/gi, "").split(/[\s.]+/).filter((p) => /^\p{L}/u.test(p));
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : parts[0]?.[1] ?? "")).toUpperCase();
}
