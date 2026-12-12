import type { Metadata } from "next";
import "./globals.css";
import "./console.css";
import { ThemeProvider } from "@/components/console/ThemeProvider";

export const metadata: Metadata = {
  title: "Route 53 Clone",
  description: "AWS Route 53-inspired DNS management console",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><ThemeProvider>{children}</ThemeProvider></body>
    </html>
  );
}
