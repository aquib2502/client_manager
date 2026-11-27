import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Client Manager",
    short_name: "Clients",
    description: "Insurance renewals and vehicle deals in one place",
    start_url: "/today",
    display: "standalone",
    background_color: "#2B2B55",
    theme_color: "#2B2B55",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
