"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Layers, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CardPreview } from "@/components/card/CardPreview";
import { createCard, getCards, getTeamDoc } from "@/lib/firebaseServices";
import { buildCardStats, computeDefaultRarity, generateShareSlug, teamSnapshot } from "@/lib/cardEngine";
import { DEFAULT_PRESET, PRESETS, type Preset } from "@/lib/cardDesign";
import { effectiveTier, tierAtLeast } from "@/lib/subscriptionEngine";
import { useAuthStore } from "@/store/authStore";
import { useCardsStore } from "@/store/appStore";
import { cn } from "@/lib/utils";
import type { Card, Match, Player, PlayerMatchStats, Team } from "@/types";

interface TeamCardsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locale: string;
  match: Match;
  players: Player[];
  stats: Record<string, PlayerMatchStats>;
}

/**
 * A coach's batch: one card per player who played the match (MVP gets an MVP card), all in the
 * same design. Each card counts against the monthly limit like a single one (createCard).
 */
export function TeamCardsDialog({ open, onOpenChange, locale, match, players, stats }: TeamCardsDialogProps) {
  const { user } = useAuthStore();
  const { addCard } = useCardsStore();
  const [team, setTeam] = useState<Team | null>(null);
  const [existing, setExisting] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [preset, setPreset] = useState<Preset>(DEFAULT_PRESET);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [created, setCreated] = useState<Card[]>([]);

  const played = useMemo(
    () => players.filter((p) => stats[p.id] && ((stats[p.id].minutesPlayed ?? 0) > 0 || stats[p.id].isMVP)),
    [players, stats]
  );

  useEffect(() => {
    if (!open || !user) return;
    Promise.all([getTeamDoc(match.teamId), getCards(user.uid)])
      .then(([t, cards]) => {
        setTeam(t);
        const has = new Set(cards.filter((c) => c.matchId === match.id).map((c) => c.playerId));
        setExisting(has);
        setSelected(new Set(played.filter((p) => !has.has(p.id)).map((p) => p.id)));
      })
      .catch((err) => console.warn("[TeamCards]", err));
  }, [open, user, match.id, match.teamId, played]);

  if (!user) return null;
  const tier = effectiveTier(user);
  const presets = PRESETS.filter((p) => user.role === "superAdmin" || tierAtLeast(tier, p.requiredTier));

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const run = async () => {
    const todo = played.filter((p) => selected.has(p.id));
    setProgress({ done: 0, total: todo.length });
    const made: Card[] = [];
    for (const player of todo) {
      const s = stats[player.id];
      const cardType = s.isMVP ? "mvp" : "match";
      try {
        const card = await createCard({
          playerId: player.id,
          playerName: player.displayName,
          userId: user.uid,
          cardType,
          rarity: computeDefaultRarity(cardType, s, player),
          templateId: preset.id,
          design: preset.design,
          season: team?.season,
          matchId: match.id,
          cardStats: buildCardStats(cardType, player, s),
          nationality: player.nationality ?? "CZ",
          ...(team && { team: teamSnapshot(team) }),
          shareSlug: generateShareSlug(),
          isPublic: false,
          effect: "none",
          aiStatus: "done",
          shareCount: 0,
          printCount: 0,
        });
        made.push(card);
        addCard(card);
        setCreated([...made]);
        setProgress({ done: made.length, total: todo.length });
      } catch (err) {
        if ((err as { code?: string }).code === "functions/resource-exhausted") {
          toast.error(`Měsíční limit kartiček je vyčerpaný. Vytvořeno ${made.length} z ${todo.length}.`);
          break;
        }
        console.warn("[TeamCards] createCard", err);
        toast.error(`Kartičku pro ${player.displayName} se nepodařilo vytvořit.`);
      }
    }
    setProgress(null);
    if (made.length) toast.success(`Hotovo: ${made.length} ${made.length === 1 ? "kartička" : made.length < 5 ? "kartičky" : "kartiček"}.`);
  };

  const busy = progress !== null;
  const close = () => {
    if (busy) return;
    setCreated([]); // next opening starts with the picker again
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Kartičky pro celý tým</DialogTitle>
        </DialogHeader>

        {created.length > 0 && !busy ? (
          <div className="space-y-4">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
              {created.map((c) => (
                <Link key={c.id} href={`/${locale}/cards/${c.id}`} className="flex justify-center">
                  <CardPreview card={c} player={players.find((p) => p.id === c.playerId)} size="sm" uniformSpace />
                </Link>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">
              Kartičky najdete ve sbírce. Rodiče připojení k hráčům je vidí hned u sebe.
            </p>
            <Button className="w-full" onClick={close}>Zavřít</Button>
          </div>
        ) : played.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nejdřív zapište statistiky: kartičky dostanou hráči, kteří v zápase hráli (minuty) nebo jsou MVP.
          </p>
        ) : (
          <div className="space-y-5">
            <div className="space-y-2">
              <p className="text-sm font-medium">Hráči ({selected.size} z {played.length})</p>
              <div className="grid sm:grid-cols-2 gap-2">
                {played.map((p) => {
                  const s = stats[p.id];
                  const on = selected.has(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={busy}
                      onClick={() => toggle(p.id)}
                      className={cn(
                        "flex items-center gap-3 rounded-xl border-2 p-2.5 text-left transition-colors",
                        on ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"
                      )}
                    >
                      <span className={cn("h-5 w-5 rounded-md border flex items-center justify-center shrink-0", on ? "bg-primary border-primary text-primary-foreground" : "border-border")}>
                        {on && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium truncate">
                          {p.displayName} {s.isMVP && <span className="text-primary text-xs font-semibold">MVP</span>}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {s.goals ?? 0} gólů · {s.assists ?? 0} asist. · {s.minutesPlayed ?? 0} min
                          {existing.has(p.id) && " · už má kartičku"}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Design pro všechny</p>
              <div className="flex gap-2 overflow-x-auto pb-2">
                {presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={busy}
                    onClick={() => setPreset(p)}
                    title={p.nameCs}
                    className={cn(
                      "shrink-0 rounded-xl border-2 p-1 transition-colors",
                      preset.id === p.id ? "border-primary" : "border-transparent hover:border-primary/40"
                    )}
                  >
                    <CardPreview
                      card={{ id: "sample", cardType: "match", rarity: "rare", cardStats: { overall: 80 }, playerName: played[0]?.displayName } as Card}
                      player={played[0]}
                      design={p.design}
                      size="sm"
                      flat
                    />
                    <span className="block text-[10px] text-center mt-1">{p.nameCs}</span>
                  </button>
                ))}
              </div>
            </div>

            <Button className="w-full gap-1.5" disabled={busy || selected.size === 0} onClick={run}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Layers className="h-4 w-4" />}
              {busy ? `Vytvářím ${progress!.done + 1} z ${progress!.total}…` : `Vytvořit ${selected.size} kartiček`}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
