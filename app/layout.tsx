import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import "./globals.css";
import Zone from "@/components/Zone";
import Interactions from "@/components/Interactions";

export const metadata: Metadata = {
  title: { default: "LearnSelf Campus", template: "%s · LearnSelf Campus" },
  description: "LearnSelf college app: academic mode and personal mode, one college per deployment.",
};

export const viewport: Viewport = {
  themeColor: "#060a1c",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Zone>{children}</Zone>
        <Interactions />
      </body>
    </html>
  );
}
