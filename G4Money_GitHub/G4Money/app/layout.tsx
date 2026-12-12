import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "G4 Money | Your money, further",
  description: "G4 Money remittance and recipient investing simulation workspace.",
  other: {
    "codex-preview": "development",
  },
  manifest: "/g4-money.webmanifest",
  icons: {
    icon: [{url:"/g4-money-icon-v3.png",type:"image/png",sizes:"1254x1254"}],
    shortcut: "/g4-money-icon-v3.png",
    apple: "/g4-money-icon-v3.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
