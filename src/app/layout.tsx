import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { TestAccountBar } from "@/components/test-account-bar";
import { AuthFromLink } from "@/components/auth-from-link";
import { UsageTracker } from "@/components/usage-tracker";
import { PERSONAL, PERSONAL_THEME } from "@/lib/desk";

// The personal desk (NEXT_PUBLIC_DESK_MODE=personal) carries no Hub name or
// logo. The icons used to be app/favicon.ico, app/icon.png and
// app/apple-icon.png (now in public/).
export const metadata: Metadata = PERSONAL
  ? {
      title: "My Desk",
      description: "Email and chats in one place",
      icons: {
        icon: [
          { url: "/desk-favicon.ico", sizes: "any" },
          { url: "/desk-icon.svg", type: "image/svg+xml" },
        ],
        apple: "/desk-icon.png",
      },
      appleWebApp: {
        capable: true,
        title: "My Desk",
        statusBarStyle: "default",
      },
    }
  : {
      title: "We The Free Labs",
      description:
        "We The Free Labs: events, attendance and actions for our communities",
      icons: {
        icon: [
          { url: "/favicon.ico", sizes: "any" },
          { url: "/brand/app-icon.png", type: "image/png" },
        ],
        apple: "/brand/app-apple-icon.png",
      },
      appleWebApp: {
        capable: true,
        title: "We The Free Labs",
        statusBarStyle: "default",
      },
    };

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#071130",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-AU"
      className={`${GeistSans.variable} ${GeistMono.variable} ${PERSONAL_THEME} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <AuthFromLink />
        {!PERSONAL && <UsageTracker />}
        {children}
        {!PERSONAL && <TestAccountBar />}
      </body>
    </html>
  );
}
