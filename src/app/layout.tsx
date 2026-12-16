import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const viewport: Viewport = {
  themeColor: "#059669",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "AgendaFlow — Web-App de Agendamento Multi-tenant",
  description:
    "Plataforma web-app de agendamento online com isolamento multi-tenant via Supabase RLS, prevenção atômica de double-booking com PostgreSQL GiST e página pública SSR.",
  applicationName: "AgendaFlow",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "AgendaFlow",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={inter.variable}>
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
