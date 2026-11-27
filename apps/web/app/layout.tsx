import type { Metadata, Viewport } from "next";
import { Lato } from "next/font/google";
import type { ReactNode } from "react";
import { RegisterSW } from "../components/RegisterSW";
import "./globals.css";

const lato = Lato({
  subsets: ["latin"],
  weight: ["400", "700", "900"],
  variable: "--font-lato",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Client Manager",
  icons: { apple: "/icon-192.png" },
  appleWebApp: { capable: true, title: "Clients", statusBarStyle: "default" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#2B2B55",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={lato.variable} suppressHydrationWarning>
      <head>
        {/* Apply the remembered sidebar state before the first paint, so it never jumps. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("cm-nav")==="collapsed")document.documentElement.dataset.nav="collapsed"}catch(e){}`,
          }}
        />
      </head>
      <body>
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
