import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { RegisterSW } from "../components/RegisterSW";
import "./globals.css";

export const metadata: Metadata = {
  title: "Client Manager",
  icons: { apple: "/icon-192.png" },
  appleWebApp: { capable: true, title: "Clients", statusBarStyle: "default" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1F2A5A",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
