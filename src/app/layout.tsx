import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "InstaPay Open Gateway — Self-Hosted Payment Gateway",
  description:
    "Open-source, self-hosted InstaPay payment gateway with REST API, HMAC webhooks, smart SMS matching, receipt OCR, and Telegram approvals.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased font-sans">
        {children}
      </body>
    </html>
  );
}
