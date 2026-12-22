import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Väderläge | Weather and warnings",
  description:
    "Weather forecasts and official warnings for Sweden. Data from SMHI.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="sv">
      <body className="antialiased">{children}</body>
    </html>
  );
}
