/** Two-letter monogram from a client's name, tinted by a stable hash of the name. */
const TINTS = [
  "bg-[#fff0da] text-[#b45f00]",
  "bg-[#dff6e5] text-[#0b7d2a]",
  "bg-[#ffe4ec] text-[#c0103f]",
  "bg-[#def4fc] text-[#0a7aa6]",
  "bg-[#e3e3f5] text-[#2b2b55]",
];

export function Initials({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts.at(-1)![0] : "")).toUpperCase();
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const tint = TINTS[hash % TINTS.length];
  const dims = size === "lg" ? "size-16 text-xl rounded-xl" : "size-11 text-sm rounded-[10px]";
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center font-black ${dims} ${tint}`}
    >
      {letters}
    </span>
  );
}
