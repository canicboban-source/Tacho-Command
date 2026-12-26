import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./landing-oled.css";
import AnalyticsConsent from "./analytics-consent";
import ServiceWorkerRegister from "./service-worker-register";
import ProductAnalyticsObserver from "./product-analytics-observer";

export const metadata: Metadata = {
  metadataBase: new URL("https://tachocommand.com"),
  title: {
    default: "TachoCommand — OLED cockpit za profesionalne vozače",
    template: "%s | TachoCommand",
  },
  description:
    "TachoCommand čita karticu vozača sa podržanog tahografa preko telefona i prikazuje aktivnosti i zbirove za sve pročitane dane.",
  applicationName: "TachoCommand",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "TachoCommand",
  },
  formatDetection: { telephone: false },
  other: { "codex-preview": "development", "application-status": "open-beta" },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
    apple: "/favicon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#020304",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        {/* Keep installation local to this origin; metadataBase is for SEO. */}
        <link rel="manifest" href="/manifest.webmanifest" />
      </head>
      <body>
        <ServiceWorkerRegister />
        <ProductAnalyticsObserver />
        {children}
        <AnalyticsConsent />
      </body>
    </html>
  );
}
