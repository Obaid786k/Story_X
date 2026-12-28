import "@fontsource/rozha-one/400.css";
import "@fontsource/tiro-devanagari-hindi/400.css";
import "@fontsource/mukta/400.css";
import "@fontsource/mukta/600.css";
import "@/styles/base.css";
import "@/styles/shell.css";
import "@/styles/reader.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { APP_NAME } from "@/lib/brand";
import { Toasts } from "@/components/ui";
import { ServiceWorker } from "@/components/ServiceWorker";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description: "A workspace for story writing teams",
  applicationName: APP_NAME,
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#f8bb18",
};

// Pehli jhalak se pehle hi sahi theme aur font size lag jaye.
const applyPrefs = `(function(){var r=document.documentElement,p={};try{p=JSON.parse(localStorage.getItem("prefs")||"{}")}catch(e){}
var t=p.theme||(matchMedia("(prefers-color-scheme: dark)").matches?"night":"day");r.dataset.theme=t;r.dataset.size=p.size||0;r.dataset.font=p.font||"serif";
var c={day:"#f8bb18",dusk:"#eab22a",night:"#171c38"}[t],m=document.querySelector('meta[name="theme-color"]');if(m)m.content=c})()`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: applyPrefs }} />
        {children}
        <Toasts />
        <ServiceWorker />
      </body>
    </html>
  );
}
