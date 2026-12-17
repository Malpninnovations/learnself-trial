/**
 * The LearnSelf mark: an L and its reflection in a glass tile.
 * The second L is the first one mirrored, which is the product's idea —
 * your own work, reflected back to you.
 */
export default function Mark({ className = "mark", id = "lsm" }: { className?: string; id?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3d7bff" />
          <stop offset=".6" stopColor="#6b6cff" />
          <stop offset="1" stopColor="#9a7bff" />
        </linearGradient>
        <linearGradient id={`${id}-s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".45" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="36" height="36" rx="12" fill={`url(#${id}-g)`} />
      <rect x="2" y="2" width="36" height="36" rx="12" fill={`url(#${id}-s)`} />
      <rect x="2.5" y="2.5" width="35" height="35" rx="11.5" fill="none" stroke="#fff" strokeOpacity=".35" />
      <path d="M14 10.5v14h7.5" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26 29.5v-14h-7.5" fill="none" stroke="#52e5f2" strokeOpacity=".9" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
