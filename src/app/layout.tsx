import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { MouseClickSound } from "@/components/mouse-click-sound";

export const metadata: Metadata = { title: "adarstudio", applicationName: "adarstudio", description: "Adarsh’s portfolio and blog." };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><MouseClickSound />{children}</body></html>;
}
