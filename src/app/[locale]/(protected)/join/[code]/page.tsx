"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Building2, Check, HeartHandshake, Loader2, UsersRound } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TeamCrest } from "@/components/card/TeamCrest";
import { acceptInvite, getInvite, updateUserDoc } from "@/lib/firebaseServices";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";
import type { InviteInfo, PlayerPosition } from "@/types";

const POSITION: Record<PlayerPosition, string> = {
  goalkeeper: "Brankář",
  defender: "Obránce",
  midfielder: "Záložník",
  forward: "Útočník",
};

/**
 * Invite link landing page. Team invite → a parent picks their child from the roster.
 * Club invite → a coach joins the club. Signed-out visitors are sent to sign in and back here.
 */
export default function JoinPage() {
  const params = useParams();
  const router = useRouter();
  const locale = (params?.locale as string) ?? "cs";
  const code = String(params?.code ?? "");
  const { user, setUser } = useAuthStore();

  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    getInvite(code)
      .then(setInvite)
      .catch((err) => {
        console.warn("[Join]", err);
        setError((err as { code?: string }).code === "functions/not-found"
          ? "Pozvánka neplatí. Možná ji trenér zrušil nebo vytvořil novou. Požádejte ho o aktuální odkaz."
          : "Pozvánku se nepodařilo načíst. Zkuste to prosím znovu.");
      });
  }, [user, code]);

  if (!user) return null;

  const accept = async () => {
    if (!invite) return;
    setBusy(true);
    try {
      if (invite.kind === "team") {
        await acceptInvite(code, picked ?? undefined);
        // Someone who joins as a parent sees "Moje děti" from now on.
        if (user.role === "player") {
          await updateUserDoc(user.uid, { role: "parent" });
          setUser({ ...user, role: "parent" });
        }
        toast.success("Hotovo! Kartičky vašeho dítěte najdete v Moje děti.");
        router.push(`/${locale}/children`);
      } else {
        await acceptInvite(code);
        setUser({ ...user, clubId: invite.id });
        toast.success(`Jste členem klubu ${invite.name}. Své týmy do něj zařadíte v nastavení týmu.`);
        router.push(`/${locale}/teams`);
      }
    } catch (err) {
      console.warn("[Join] accept", err);
      const c = (err as { code?: string }).code;
      toast.error(
        c === "functions/failed-precondition"
          ? "Tohle je váš vlastní tým. Pozvánka je pro rodiče hráčů."
          : "Připojení se nepodařilo. Zkuste to prosím znovu."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto space-y-6">
      {error ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-center space-y-3">
          <p className="text-sm text-muted-foreground">{error}</p>
          <Link href={`/${locale}/dashboard`}>
            <Button variant="outline" size="sm">Na přehled</Button>
          </Link>
        </div>
      ) : !invite ? (
        <div className="space-y-3">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-48 rounded-2xl" />
        </div>
      ) : (
        <>
          <div className="flex items-center gap-4 rounded-2xl border border-border bg-card p-5">
            {invite.kind === "team" ? (
              <TeamCrest
                team={{ name: invite.name, ...(invite.logoURL && { logoUrl: invite.logoURL }) }}
                fallbackColor="oklch(0.6 0.13 75)"
                style={{ width: 48, height: 48 }}
              />
            ) : (
              <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                <Building2 className="h-6 w-6 text-primary" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                {invite.kind === "team" ? "Pozvánka do týmu" : "Pozvánka do klubu"}
              </p>
              <h1 className="text-xl font-display font-bold truncate">{invite.name}</h1>
              {invite.season && <p className="text-xs text-muted-foreground">Sezóna {invite.season}</p>}
            </div>
          </div>

          {invite.kind === "team" ? (
            <div className="space-y-3">
              <div>
                <h2 className="font-semibold flex items-center gap-2">
                  <HeartHandshake className="h-4 w-4 text-primary" />
                  Které dítě je vaše?
                </h2>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Uvidíte jeho kartičky a budete rozhodovat o jejich zveřejnění. Máte-li v týmu víc dětí,
                  připojte se ke každému zvlášť.
                </p>
              </div>
              {(invite.roster ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground rounded-xl border border-dashed border-border p-6 text-center">
                  Soupiska týmu je zatím prázdná. Požádejte trenéra, ať hráče doplní.
                </p>
              ) : (
                <div className="grid gap-2">
                  {invite.roster!.map((p) => (
                    <button
                      key={p.playerId}
                      type="button"
                      disabled={p.linked}
                      onClick={() => setPicked(p.playerId)}
                      className={cn(
                        "flex items-center gap-3 rounded-xl border-2 p-3 text-left transition-colors",
                        picked === p.playerId ? "border-primary bg-primary/5" : "border-border hover:border-primary/40",
                        p.linked && "opacity-60 cursor-default"
                      )}
                    >
                      <span className="h-9 w-9 rounded-full bg-muted flex items-center justify-center font-display text-sm shrink-0">
                        {p.jerseyNumber ?? p.displayName.slice(0, 1)}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-medium truncate">{p.displayName}</span>
                        <span className="block text-xs text-muted-foreground">{POSITION[p.position]}</span>
                      </span>
                      {p.linked && (
                        <span className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1">
                          <Check className="h-3.5 w-3.5" /> už připojeno
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
              <Button className="w-full" disabled={!picked || busy} onClick={accept}>
                {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Připojit se k dítěti
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground flex gap-2">
                <UsersRound className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                Jako trenér klubu budete moci zařadit své týmy do klubu. Správce klubu uvidí jejich přehled; vaše
                hráče, zápasy a kartičky dál spravujete vy.
              </p>
              <Button className="w-full" disabled={busy} onClick={accept}>
                {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Připojit se ke klubu
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
