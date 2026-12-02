import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "人生價值拍賣會",
  description: "和小家朋友一起競標人生願望，看看彼此最珍惜的事。",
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
    <html lang="zh-TW">
      <body className="antialiased">{children}</body>
    </html>
  );
}
