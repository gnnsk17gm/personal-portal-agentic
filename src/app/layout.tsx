import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Sidebar from "@/components/layout/Sidebar";
import { SidebarProvider } from "@/components/layout/SidebarProvider";
import Header from "@/components/layout/Header";
import { getPortalMode } from "@/lib/portalModeServer";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Personal Portal",
  description: "ブリーフィング・タスク管理・ナレッジベースを統合するパーソナルポータル",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const mode = await getPortalMode();

  return (
    <html
      lang="ja"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex h-full min-h-screen flex-col bg-slate-50 text-slate-900">
        <SidebarProvider>
          <Sidebar mode={mode} />
          <div className="flex min-w-0 flex-1 flex-col">
            <Header mode={mode} />
            <main className="flex-1 overflow-y-auto p-6">{children}</main>
          </div>
        </SidebarProvider>
      </body>
    </html>
  );
}
