import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { Great_Vibes, Inter, Oswald } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { Toaster } from "react-hot-toast";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { CookieConsent } from "@/components/legal/CookieConsent";
import { PwaSetup } from "@/components/pwa/PwaSetup";
import { routing } from "@/i18n/routing";
import "@/app/globals.css";

const inter = Inter({ variable: "--font-sans", subsets: ["latin"] });
const oswald = Oswald({ variable: "--font-display", subsets: ["latin"] });
// Handwritten "signature" names on icon-style cards; latin-ext covers Czech diacritics.
const greatVibes = Great_Vibes({ variable: "--font-script", weight: "400", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: {
    default: "Fotbalové Kartičky",
    template: "%s | Fotbalové Kartičky",
  },
  description:
    "Personalizované fotbalové kartičky pro hráče, týmy a kluby. Generuj, sbírej a sdílej.",
  manifest: "/manifest.json",
  icons: {
    icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192" }],
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "FKartičky",
  },
  other: {
    "mobile-web-app-capable": "yes",
    "msapplication-TileColor": "#11131a",
  },
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!routing.locales.includes(locale as "cs" | "en")) {
    notFound();
  }

  setRequestLocale(locale);

  const messages = await getMessages();

  return (
    <html
      lang={locale}
      className={`${inter.variable} ${oswald.variable} ${greatVibes.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* The browser fires beforeinstallprompt early — often before the app's JS has loaded.
            Catch it here and hand it to use-install.ts (window.__fkInstallPrompt + event). */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__fkInstallPrompt=e;window.dispatchEvent(new Event('fk-installprompt'));});",
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <NextIntlClientProvider messages={messages}>
          <ThemeProvider>
            <AuthProvider>
              {children}
              <PwaSetup />
              <CookieConsent />
              <Toaster
                position="top-right"
                toastOptions={{
                  className:
                    "!bg-card !text-card-foreground !border !border-border !rounded-lg !text-sm",
                  duration: 4000,
                }}
              />
            </AuthProvider>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
