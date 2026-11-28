"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { HeartHandshake, Loader2, LogOut, ShieldCheck, Ticket } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { CardPreview } from "@/components/card/CardPreview";
import { getChildrenCards, getMyChildren, removeGuardian, setPublicConsent } from "@/lib/firebaseServices";
import { useAuthStore } from "@/store/authStore";
import type { Card, Player } from "@/types";

/** A parent's view: children linked through team invites, their cards and publishing consent. */
export default function ChildrenPage() {
  const { user } = useAuthStore();
  const router = useRouter();
  const locale = (useParams()?.locale as string) ?? "cs";
  const [children, setChildren] = useState<Player[] | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [consentFor, setConsentFor] = useState<Player | null>(null);
  const [leaving, setLeaving] = useState<Player | null>(null);

  useEffect(() => {
    if (!user) return;
    Promise.all([getMyChildren(user.uid), getChildrenCards(user.uid)])
      .then(([kids, kidCards]) => {
        setChildren(kids.sort((a, b) => a.displayName.localeCompare(b.displayName, "cs")));
        setCards(kidCards);
      })
      .catch((err) => {
        console.warn("[Children]", err);
        setChildren([]);
        toast.error("Nepodařilo se načíst děti.");
      });
  }, [user]);

  if (!user) return null;

  const patchChild = (id: string, patch: Partial<Player>) =>
    setChildren((list) => list?.map((c) => (c.id === id ? { ...c, ...patch } : c)) ?? null);

  const changeConsent = async (child: Player, allow: boolean) => {
    setBusy(child.id);
    try {
      await setPublicConsent(child.userId, child.id, allow);
      if (allow) {
        patchChild(child.id, { publicConsent: { by: user.uid, name: user.displayName, at: null as never } });
        toast.success("Souhlas uložen. Trenér teď může kartičky zveřejnit.");
      } else {
        patchChild(child.id, { publicConsent: undefined, isPublic: false });
        setCards((list) => list.map((c) => (c.playerId === child.id ? { ...c, isPublic: false } : c)));
        toast.success("Souhlas odvolán. Všechny veřejné kartičky dítěte jsou skryté.");
      }
    } catch (err) {
      console.warn("[Children] consent", err);
      toast.error("Nepodařilo se uložit.");
    } finally {
      setBusy(null);
      setConsentFor(null);
    }
  };

  const leave = async (child: Player) => {
    setBusy(child.id);
    try {
      await removeGuardian(child.userId, child.id);
      setChildren((list) => list?.filter((c) => c.id !== child.id) ?? null);
      setCards((list) => list.filter((c) => c.playerId !== child.id));
      toast.success("Odpojeno.");
    } catch (err) {
      console.warn("[Children] leave", err);
      toast.error("Nepodařilo se odpojit.");
    } finally {
      setBusy(null);
      setLeaving(null);
    }
  };

  const joinForm = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const c = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (c) router.push(`/${locale}/join/${c}`);
      }}
      className="flex gap-2"
    >
      <Input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Kód pozvánky, např. K7M2Q9XA"
        className="font-mono uppercase"
        maxLength={12}
      />
      <Button type="submit" variant="outline" disabled={!code.trim()} className="gap-1.5 shrink-0">
        <Ticket className="h-4 w-4" />
        Použít kód
      </Button>
    </form>
  );

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold">Moje děti</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Kartičky dětí z týmů, ke kterým jste se připojili přes pozvánku trenéra.
        </p>
      </div>

      {children === null ? (
        <div className="space-y-3">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      ) : children.length === 0 ? (
        <div className="max-w-xl rounded-2xl border border-dashed border-border p-6 space-y-4">
          <div className="flex gap-3">
            <HeartHandshake className="h-6 w-6 text-primary shrink-0" />
            <div className="text-sm text-muted-foreground space-y-1">
              <p className="font-medium text-foreground">Zatím nejste připojeni k žádnému dítěti.</p>
              <p>
                Požádejte trenéra o pozvánku do týmu: odkaz nebo kód najde v nastavení týmu. Pak si jen vyberete
                své dítě ze soupisky.
              </p>
              <p>
                Hraje vaše dítě bez trenéra v aplikaci? Kartičky mu můžete tvořit sami v sekci{" "}
                <Link href={`/${locale}/players`} className="text-primary hover:underline">
                  Hráči
                </Link>
                .
              </p>
            </div>
          </div>
          {joinForm}
        </div>
      ) : (
        <>
          {children.map((child) => {
            const childCards = cards.filter((c) => c.playerId === child.id);
            const consent = !!child.publicConsent;
            return (
              <section key={`${child.userId}-${child.id}`} className="rounded-2xl border border-border bg-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-display font-bold">{child.displayName}</h2>
                    <p className="text-xs text-muted-foreground">
                      {childCards.length} {childCards.length === 1 ? "kartička" : childCards.length < 5 && childCards.length > 0 ? "kartičky" : "kartiček"}
                      {child.careerStats ? ` · ${child.careerStats.matchesPlayed} zápasů · ${child.careerStats.goals} gólů` : ""}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-1.5 text-xs text-muted-foreground"
                    onClick={() => setLeaving(child)}
                    disabled={busy === child.id}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Odpojit se
                  </Button>
                </div>

                <div className="flex items-start justify-between gap-4 rounded-xl border border-border p-3">
                  <div className="flex gap-2.5">
                    <ShieldCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium">Souhlas se zveřejněním</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {consent
                          ? `Povoleno${child.publicConsent?.name ? ` (${child.publicConsent.name})` : ""}. Trenér smí kartičky a profil dítěte zveřejnit, kdokoli s odkazem je pak uvidí.`
                          : "Bez souhlasu nejde kartičky ani profil dítěte zveřejnit. Vidíte je jen vy a trenér."}
                      </p>
                    </div>
                  </div>
                  {busy === child.id ? (
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  ) : (
                    <Switch
                      checked={consent}
                      onCheckedChange={(v) => (v ? setConsentFor(child) : changeConsent(child, false))}
                      aria-label="Souhlas se zveřejněním"
                    />
                  )}
                </div>

                {childCards.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Trenér zatím žádnou kartičku nevytvořil.</p>
                ) : (
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-1">
                    {childCards.map((card) => (
                      <Link key={card.id} href={`/${locale}/cards/${card.id}`} className="flex justify-center">
                        <CardPreview card={card} player={child} size="sm" uniformSpace />
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
          <div className="max-w-xl space-y-2">
            <p className="text-sm font-medium">Další dítě v jiném týmu?</p>
            {joinForm}
          </div>
        </>
      )}

      <AlertDialog open={!!consentFor} onOpenChange={(o) => !o && setConsentFor(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Povolit zveřejnění?</AlertDialogTitle>
            <AlertDialogDescription>
              Trenér pak bude moci zveřejnit kartičky a profil dítěte {consentFor?.displayName}: jméno, fotku a
              statistiky uvidí kdokoli s odkazem. Souhlas můžete kdykoli odvolat a vše veřejné se tím okamžitě
              skryje.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Zrušit</AlertDialogCancel>
            <AlertDialogAction onClick={() => consentFor && changeConsent(consentFor, true)}>Povolit</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!leaving} onOpenChange={(o) => !o && setLeaving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Odpojit se od dítěte?</AlertDialogTitle>
            <AlertDialogDescription>
              Přestanete vidět kartičky dítěte {leaving?.displayName}. Pokud jste dali souhlas se zveřejněním,
              zanikne. Kartičky zůstanou trenérovi. Připojit se můžete znovu přes pozvánku.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Zrušit</AlertDialogCancel>
            <AlertDialogAction onClick={() => leaving && leave(leaving)}>Odpojit</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
