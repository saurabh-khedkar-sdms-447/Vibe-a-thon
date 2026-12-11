/** Local table setting. No remote image, no layout shift: the frame has a fixed aspect. */
export function HeroStill() {
  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-md border border-line bg-[#2a241f] shadow-md sm:aspect-[5/4] lg:aspect-[4/5]">
      <svg viewBox="0 0 480 600" className="h-full w-full" role="img" aria-label="A set table with a plate, bowl and folded cloth">
        <rect width="480" height="600" fill="#2a241f" />
        <rect x="36" y="36" width="408" height="528" fill="none" stroke="#6d5c4e" strokeWidth="1" />
        <ellipse cx="240" cy="318" rx="148" ry="148" fill="#3a312b" />
        <ellipse cx="240" cy="318" rx="118" ry="118" fill="#f4efe8" />
        <ellipse cx="240" cy="318" rx="86" ry="86" fill="none" stroke="#d9cfc3" strokeWidth="1.5" />
        <ellipse cx="240" cy="318" rx="28" ry="18" fill="#a8482a" opacity="0.9" />
        <rect x="78" y="86" width="92" height="148" rx="2" fill="#efe6da" />
        <path d="M92 118h64M92 132h48" stroke="#c4b4a4" strokeWidth="1" />
        <rect x="338" y="392" width="18" height="112" rx="8" fill="#c9b7a6" />
        <rect x="366" y="400" width="8" height="104" rx="4" fill="#b7a394" />
        <circle cx="118" cy="430" r="34" fill="#efe6da" />
        <circle cx="118" cy="430" r="22" fill="none" stroke="#d2c4b4" strokeWidth="1.5" />
        <text x="240" y="548" textAnchor="middle" fill="#d8cbbd" fontSize="12" letterSpacing="3.2">
          RESIDENCY LANE
        </text>
      </svg>
    </div>
  );
}
