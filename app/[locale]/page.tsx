import type { Metadata } from "next";
import { notFound } from "next/navigation";
import LandingPage, { type Locale } from "../landing-page";

const locales = ["sr", "en", "de", "ru", "bg", "ro", "hu"] as const satisfies readonly Locale[];

const seo = {
  hu: {"title": "TachoCommand — A te napod. A te kezedben.", "description": "Csatlakoztasd a tachográfot. Olvasd ki a kártyát. Tekintsd át az előzményeidet — érthetően, a telefonodon.", "openGraphLocale": "hu_HU"},
  ro: {"title": "TachoCommand — Ziua ta. În mâinile tale.", "description": "Conectează tahograful. Citește cardul. Înțelege-ți istoricul — clar și direct pe telefon.", "openGraphLocale": "ro_RO"},
  bg: {"title": "TachoCommand — Твоят ден. В твоите ръце.", "description": "Свържи тахографа. Прочети картата. Разгледай своята история — ясно и направо на телефона.", "openGraphLocale": "bg_BG"},
  ru: {"title": "TachoCommand — Твой день. В твоих руках.", "description": "Подключи тахограф. Считай карту. Посмотри свою историю — понятно и прямо на телефоне.", "openGraphLocale": "ru_RU"},
  sr: {
    title: "TachoCommand — Smart Tacho 2 cockpit za profesionalne vozače",
    description:
      "Očitaj karticu vozača preko Bluetooth-a, u Chrome-u na Android telefonu. Pregledaj vožnju, rad i odmor za svaki dan pročitan sa kartice.",
    openGraphLocale: "sr_RS",
  },
  en: {
    title: "TachoCommand — Smart Tacho 2 driver-card cockpit",
    description:
      "Read your driver card over Bluetooth with Chrome on an Android phone. Review driving, work and rest for every day read from the card.",
    openGraphLocale: "en_GB",
  },
  de: {
    title: "TachoCommand — Smart Tacho 2 Fahrerkarte-Cockpit",
    description:
      "Fahrerkarte per Bluetooth mit Chrome auf dem Android-Smartphone auslesen. Lenkzeit, Arbeit und Ruhe für jeden ausgelesenen Tag ansehen.",
    openGraphLocale: "de_AT",
  },
} as const;

const languageAlternates = {
  hu: "/hu",
  ro: "/ro",
  bg: "/bg",
  ru: "/ru",
  sr: "/sr",
  en: "/en",
  de: "/de",
  "x-default": "/",
};

const isLocale = (value: string): value is Locale =>
  locales.includes(value as Locale);

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: Readonly<{ params: Promise<{ locale: string }> }>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};

  const meta = seo[locale];
  return {
    title: { absolute: meta.title },
    description: meta.description,
    alternates: {
      canonical: `/${locale}`,
      languages: languageAlternates,
    },
    openGraph: {
      type: "website",
      url: `/${locale}`,
      siteName: "TachoCommand",
      title: meta.title,
      description: meta.description,
      locale: meta.openGraphLocale,
    },
    twitter: {
      card: "summary",
      title: meta.title,
      description: meta.description,
    },
  };
}

export default async function LocaleLandingPage({
  params,
}: Readonly<{ params: Promise<{ locale: string }> }>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const meta = seo[locale];
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `https://tachocommand.com/${locale}#page`,
        url: `https://tachocommand.com/${locale}`,
        name: meta.title,
        description: meta.description,
        inLanguage: locale,
        isPartOf: { "@id": "https://tachocommand.com/#website" },
      },
      {
        "@type": "SoftwareApplication",
        "@id": "https://tachocommand.com/#software",
        name: "TachoCommand",
        url: "https://tachocommand.com/",
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Android",
        description: meta.description,
        inLanguage: locale,
        browserRequirements: "Android with a supported Chromium browser and Web Bluetooth",
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <LandingPage initialLocale={locale} canonicalLocaleRoute />
    </>
  );
}
