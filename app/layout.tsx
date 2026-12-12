import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { Chakra_Petch, Sora } from "next/font/google";
import { Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Footer } from "@/components/footer";
import "./globals.css";
import "./palette.css";

const chakraPetch = Chakra_Petch({
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-chakra",
  subsets: ["latin"],
  display: "swap",
  fallback: ["system-ui", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", "sans-serif"],
});

const sora = Sora({
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-sora",
  subsets: ["latin"],
  display: "swap",
  fallback: ["system-ui", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", "sans-serif"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#080d16",
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://steadfast-coaching.com"),
  title: {
    default: "Steadfast",
    template: "%s | Steadfast",
  },
  description:
    "Inspired by the call to remain steadfast under trial, Steadfast equips men to build resilient bodies and unwavering discipline through structured coaching and consistent execution.",
  icons: {
    icon: "/brand/Steadfast_logo_pictoral.png",
    apple: "/brand/Steadfast_logo_pictoral.png",
  },
  openGraph: {
    title: "Steadfast",
    description:
      "Inspired by the call to remain steadfast under trial, Steadfast equips men to build resilient bodies and unwavering discipline through structured coaching and consistent execution.",
    url: "/",
    siteName: "Steadfast",
    images: [
      {
        url: "/brand/Steadfast_logo.png",
        width: 1200,
        height: 630,
        alt: "Steadfast Logo",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Steadfast",
    description:
      "Inspired by the call to remain steadfast under trial, Steadfast equips men to build resilient bodies and unwavering discipline through structured coaching and consistent execution.",
    images: ["/brand/Steadfast_logo.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider>
      <html lang="en" className="dark" suppressHydrationWarning>
        <body
          className={`${sora.variable} ${chakraPetch.variable} ${geistMono.variable} antialiased bg-black text-white`}
        >
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-gray-900 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
          >
            Skip to content
          </a>
          {children}
          <Footer />
          <Analytics />
          <SpeedInsights />
        </body>
      </html>
    </ClerkProvider>
  );
}
