import Link from "next/link";
import {
  ArrowRight,
  Check,
  HeartHandshake,
  Layers,
  Printer,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { LegalFooter } from "@/components/legal/LegalFooter";
import { CardPreview } from "@/components/card/CardPreview";
import { Button } from "@/components/ui/button";
import { FREE_MODE_AI_CREDITS, isPaidMode } from "@/lib/billing";
import { getPreset } from "@/lib/cardDesign";
import { TIER_LIMITS, TIER_PRICES_CZK, TIER_PRICES_YEARLY_CZK } from "@/lib/subscriptionEngine";
import type { Card } from "@/types";

const features: { icon: LucideIcon; title: string; description: string }[] = [
  { icon: Swords, title: "Kartičky ze zápasů", description: "Hodnocení a vzácnost se spočítají ze skutečných statistik zápasu." },
  { icon: Sparkles, title: "AI Studio", description: "Oslava gólu, komiks, stadion za hráčem. Každý krok jde vrátit." },
  { icon: Layers, title: "Přes 50 designů", description: "Ozdobné rámy, pozadí, efekty jako u sběratelských karet. I v barvách klubu." },
  { icon: HeartHandshake, title: "Trenér a rodiče", description: "Trenér tvoří kartičky celému týmu, rodiče je vidí u sebe." },
  { icon: Printer, title: "Tisk do alba", description: "PDF s ořezovou čarou přesně podle tvaru karty, samolepky i album." },
  { icon: Trophy, title: "Úspěchy a XP", description: "Rozbalení balíčku, úrovně a odznaky. Motivace hrát a zlepšovat se." },
];

// Sample cards for the hero — drawn by the same renderer as in the app.
const sample = (id: string, preset: string, name: string, overall: number, rarity: Card["rarity"]): Card =>
  ({
    id,
    playerName: name,
    cardType: "match",
    rarity,
    templateId: preset,
    design: getPreset(preset)?.design,
    nationality: "CZ",
    team: { name: "FK Kartičky", color: "#1e3a8a" },
    cardStats: { overall, pace: 86, shooting: 78, passing: 81, dribbling: 88, defending: 52, physical: 74 },
    shareCount: 0,
    printCount: 0,
    isPublic: false,
    aiStatus: "done",
    effect: "none",
  }) as unknown as Card;

const heroCards = [
  sample("hero-1", "ed-scream", "Novák", 85, "epic"),
  sample("hero-2", "base-gold", "Dvořák", 87, "legendary"),
  sample("hero-3", "ed-icon", "Svoboda", 91, "mythic"),
];

function Eyebrow({ n, children }: { n?: string; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.22em] text-primary">
      {n && <span className="text-muted-foreground">{n}</span>}
      {children}
    </p>
  );
}

export default function LandingPage() {
  const paid = isPaidMode();
  return (
    <div className="min-h-screen flex flex-col app-ambient">
      <PublicHeader />

      {/* Hero */}
      <section className="px-4 pt-16 pb-24 md:pt-24">
        <div className="max-w-6xl mx-auto grid md:grid-cols-[1.1fr_0.9fr] gap-12 items-center">
          <div className="space-y-6">
            <Eyebrow>Česká fotbalová platforma</Eyebrow>
            <h1 className="font-display font-light uppercase leading-[1.14] text-5xl sm:text-6xl lg:text-7xl tracking-wide">
              Tvoje fotbalové
              <br />
              <span className="gradient-text">kartičky</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-xl leading-relaxed">
              Sběratelské kartičky jako od profesionálních lig. S fotkou hráče, jeho týmem a čísly z jeho skutečných
              zápasů. Pro děti, rodiče, trenéry i kluby.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Link href="/cs/auth/register">
                <Button size="lg" className="w-full sm:w-auto gap-2">
                  Začít zdarma <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/cs/auth/login">
                <Button variant="outline" size="lg" className="w-full sm:w-auto">
                  Přihlásit se
                </Button>
              </Link>
            </div>
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Soukromé, dokud rodič nerozhodne jinak. Bez reklam.
            </p>
          </div>

          <div className="flex justify-center items-end gap-2 sm:gap-4" aria-hidden>
            <div className="-rotate-6 translate-y-6 hidden sm:block">
              <CardPreview card={heroCards[0]} size="md" />
            </div>
            <div className="z-10">
              <CardPreview card={heroCards[1]} size="lg" />
            </div>
            <div className="rotate-6 translate-y-6 hidden sm:block">
              <CardPreview card={heroCards[2]} size="md" />
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-20 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-12 space-y-4">
            <Eyebrow n="01">Co aplikace umí</Eyebrow>
            <h2 className="font-display font-light text-4xl md:text-5xl leading-tight">
              Z každého zápasu vzpomínka do ruky
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map(({ icon: Icon, title, description }) => (
              <div
                key={title}
                className="group bg-card/70 backdrop-blur border border-border rounded-2xl p-6 space-y-3 transition-colors hover:border-primary/40"
              >
                <div className="h-11 w-11 rounded-xl bg-primary/10 ring-1 ring-primary/25 flex items-center justify-center text-primary">
                  <Icon className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <h3 className="font-display text-xl tracking-wide">{title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-20 px-4">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-10 space-y-4">
            <div className="flex justify-center">
              <Eyebrow n="02">Ceny</Eyebrow>
            </div>
            <h2 className="font-display font-light text-4xl md:text-5xl">
              {paid ? "Začněte zdarma" : "Zdarma pro všechny"}
            </h2>
            <p className="text-muted-foreground">
              {paid ? "Upgradujte, až budete potřebovat víc." : "Všechny funkce jsou teď odemčené a nic neplatíte."}
            </p>
          </div>
          {paid ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-2xl mx-auto">
              <PriceCard
                name="Zdarma"
                price="0 Kč"
                note="navždy"
                items={[
                  `${TIER_LIMITS.free.cardsPerMonth} kartičky měsíčně`,
                  `${TIER_LIMITS.free.aiCreditsPerMonth} AI úpravy měsíčně`,
                  "Základní designy",
                  "Sdílení odkazem",
                  `Až ${TIER_LIMITS.free.maxPlayers} hráči`,
                ]}
                cta="Začít zdarma"
              />
              <PriceCard
                highlight
                name="Premium"
                price={`${TIER_PRICES_CZK.premium} Kč`}
                note={`měsíčně · nebo ${TIER_PRICES_YEARLY_CZK.premium?.toLocaleString("cs-CZ")} Kč ročně`}
                items={[
                  `${TIER_LIMITS.premium.cardsPerMonth} kartiček měsíčně`,
                  `AI Studio (${TIER_LIMITS.premium.aiCreditsPerMonth} úprav měsíčně)`,
                  "Tisk kartiček",
                  "Všechny designy",
                  "Neomezený počet hráčů",
                ]}
                cta="Vyzkoušet Premium"
              />
            </div>
          ) : (
            <div className="max-w-md mx-auto">
              <PriceCard
                highlight
                name="Vše odemčené"
                price="0 Kč"
                items={[
                  "Neomezené kartičky a všechny designy",
                  `AI Studio (${FREE_MODE_AI_CREDITS} úprav měsíčně)`,
                  "Tisk kartiček",
                  "Neomezený počet hráčů a týmů",
                ]}
                cta="Začít zdarma"
              />
            </div>
          )}
        </div>
      </section>

      <LegalFooter />
    </div>
  );
}

function PriceCard({
  name,
  price,
  note,
  items,
  cta,
  highlight,
}: {
  name: string;
  price: string;
  note?: string;
  items: string[];
  cta: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={
        highlight
          ? "rounded-2xl p-6 space-y-5 bg-card/80 backdrop-blur border border-primary/50 shadow-glow"
          : "rounded-2xl p-6 space-y-5 bg-card/70 backdrop-blur border border-border"
      }
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{name}</p>
        <p className="font-display text-4xl mt-2">{price}</p>
        {note && <p className="text-xs text-muted-foreground mt-1">{note}</p>}
      </div>
      <ul className="space-y-2.5 text-sm">
        {items.map((item) => (
          <li key={item} className="flex gap-2.5">
            <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
            <span className="text-muted-foreground">{item}</span>
          </li>
        ))}
      </ul>
      <Link href="/cs/auth/register" className="block">
        <Button className="w-full" variant={highlight ? "default" : "outline"}>
          {cta}
        </Button>
      </Link>
    </div>
  );
}
