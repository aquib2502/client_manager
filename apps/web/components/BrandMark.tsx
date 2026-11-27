import Image from "next/image";

/**
 * The Client Manager logo (CM monogram). Built from scripts/logo-source.png by
 * scripts/make-icons.mjs: `light` is the white version for dark surfaces (sidebar, login,
 * splash), `dark` the black version for light surfaces.
 */
export function BrandMark({
  width = 150,
  tone = "light",
  priority,
  className = "",
}: {
  width?: number;
  tone?: "light" | "dark";
  priority?: boolean;
  className?: string;
}) {
  // Source is 843 x 525
  const height = Math.round((width * 525) / 843);
  return (
    <Image
      src={tone === "light" ? "/logo-white.png" : "/logo.png"}
      alt="Client Manager"
      width={width}
      height={height}
      priority={priority}
      draggable={false}
      className={`h-auto max-w-full select-none ${className}`}
    />
  );
}
