import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ui/ToastProvider";

export const metadata: Metadata = {
  title: "ARVEL – Crafted Living | Resin Art CRM & WhatsApp Studio",
  description:
    "Premium CRM for ARVEL – Crafted Living with official Meta WhatsApp Business App Coexistence, resin art catalog, orders, pipelines, and live analytics.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased selection:bg-violet-200 selection:text-violet-900">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
