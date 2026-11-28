"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthStore } from "@/store/authStore";
import { useRouter, useParams } from "next/navigation";
import toast from "react-hot-toast";
import { getClubTeams, getClubsByOwner, createClub, updateClub } from "@/lib/firebaseServices";
import { ClubForm } from "@/components/club/ClubForm";
import { effectiveTier } from "@/lib/subscriptionEngine";
import { canManageClub } from "@/lib/roles";
import { currentSeason } from "@/lib/validation";
import { ClubBrandingEditor } from "@/components/club/ClubBrandingEditor";
import { InvitePanel } from "@/components/team/InvitePanel";
import { TeamCrest } from "@/components/card/TeamCrest";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Building2, Users, Layers, X, Plus, CalendarDays } from "lucide-react";
import type { Club, Team } from "@/types";

export default function ClubSettingsPage() {
  const { user } = useAuthStore();
  const router = useRouter();
  const params = useParams();
  const locale = (params?.locale as string) ?? "cs";

  const [club, setClub] = useState<Club | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [season, setSeason] = useState(currentSeason());

  useEffect(() => {
    if (!user) return;
    if (!canManageClub(user.role)) {
      router.replace(`/${locale}/dashboard`);
      return;
    }
    // The club the user owns (one per account).
    getClubsByOwner(user.uid)
      .then(async ([c]) => {
        setClub(c ?? null);
        if (c) setTeams(await getClubTeams(c.id));
      })
      .catch((err) => console.warn("[Club]", err))
      .finally(() => setLoading(false));
  }, [user, router, locale]);

  const handleCreate = async (data: Partial<Club>) => {
    if (!user) return;
    const newClub = await createClub({ ...data, ownerId: user.uid, seasons: [currentSeason()] });
    setClub(newClub);
  };

  const handleUpdate = async (data: Partial<Club>) => {
    if (!club) return;
    await updateClub(club.id, data);
    setClub((prev) => (prev ? { ...prev, ...data } : prev));
  };

  const removeCoach = async (uid: string) => {
    if (!club) return;
    const memberNames = { ...club.memberNames };
    delete memberNames[uid];
    try {
      await handleUpdate({ memberIds: (club.memberIds ?? []).filter((m) => m !== uid), memberNames });
      toast.success("Trenér odebrán. Jeho týmy už do klubu nepůjde zařadit.");
    } catch {
      toast.error("Nepodařilo se odebrat.");
    }
  };

  const addSeason = async () => {
    if (!club) return;
    const s = season.trim();
    if (!/^\d{4}\/\d{2}$/.test(s)) {
      toast.error("Sezóna ve tvaru rok/rok, např. 2026/27.");
      return;
    }
    const seasons = [s, ...(club.seasons ?? []).filter((x) => x !== s)].sort().reverse();
    await handleUpdate({ seasons });
  };

  if (!user) return null;

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full max-w-md" />
      </div>
    );
  }

  const tierLabels: Record<string, string> = { free: "Free", premium: "Premium", team: "Team", club: "Klub" };
  const coaches = club?.memberIds ?? [];
  const teamsByCoach = (uid: string) => teams.filter((t) => t.coachId === uid);

  return (
    <div className="p-6 max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
          <Building2 className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h1 className="text-xl font-bold">{club?.name ?? "Klub"}</h1>
          <p className="text-sm text-muted-foreground">Týmy, trenéři, sezóny a branding klubu</p>
        </div>
        {club && (
          <Badge variant="outline" className="ml-auto">
            {tierLabels[club.subscriptionTier] ?? club.subscriptionTier}
          </Badge>
        )}
      </div>

      {!club ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground space-y-1">
            <p>Zatím nemáte vytvořený klub.</p>
            <p>
              Po vytvoření pozvete trenéry odkazem; ti pak své týmy zařadí do klubu a vy uvidíte jejich přehled.
              Hráče, zápasy a kartičky dál spravují trenéři.
            </p>
          </div>
          <ClubForm onSubmit={handleCreate} />
        </div>
      ) : (
        <Tabs defaultValue="teams">
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="teams">Týmy</TabsTrigger>
            <TabsTrigger value="coaches">Trenéři</TabsTrigger>
            <TabsTrigger value="seasons">Sezóny</TabsTrigger>
            <TabsTrigger value="details">Informace</TabsTrigger>
            <TabsTrigger value="branding">Branding</TabsTrigger>
          </TabsList>

          <TabsContent value="teams" className="pt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground max-w-md">
                Hráči patří do týmů, týmy do klubu. Tým založíte sami, nebo ho do klubu zařadí pozvaný trenér.
              </p>
              <Link href={`/${locale}/teams/new?clubId=${club.id}`}>
                <Button size="sm" className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  Založit tým v klubu
                </Button>
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-muted/50 rounded-xl p-4 text-center">
                <Layers className="h-4 w-4 text-muted-foreground mx-auto mb-1" />
                <p className="text-2xl font-bold font-display">{teams.length}</p>
                <p className="text-xs text-muted-foreground">Týmů</p>
              </div>
              <div className="bg-muted/50 rounded-xl p-4 text-center">
                <Users className="h-4 w-4 text-muted-foreground mx-auto mb-1" />
                <p className="text-2xl font-bold font-display">{coaches.length}</p>
                <p className="text-xs text-muted-foreground">Trenérů</p>
              </div>
            </div>
            {teams.length === 0 ? (
              <p className="text-sm text-muted-foreground rounded-xl border border-dashed border-border p-6 text-center">
                Zatím žádné týmy. Pozvěte trenéry (záložka Trenéři); své týmy zařadí do klubu v nastavení týmu.
                Vlastní tým do klubu zařadíte stejně.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-2">
                {[...teams]
                  .sort((a, b) => (b.season ?? "").localeCompare(a.season ?? "") || a.name.localeCompare(b.name, "cs"))
                  .map((t) => {
                    const coachName = t.coachId === user.uid ? "vy" : club.memberNames?.[t.coachId] ?? "trenér";
                    const inner = (
                      <div className="flex items-center gap-3 p-3 rounded-xl border border-border bg-card hover:border-primary/40 transition-colors">
                        <TeamCrest
                          team={{ name: t.name, ...(t.logoURL && { logoUrl: t.logoURL }), ...(t.primaryColor && { color: t.primaryColor }) }}
                          fallbackColor={t.primaryColor ?? "#1e3a8a"}
                          style={{ width: 36, height: 36 }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{t.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {t.season}
                            {t.ageGroup ? ` · ${t.ageGroup}` : ""} · trenér: {coachName} · {t.memberIds?.length ?? 0} rodičů
                          </p>
                        </div>
                      </div>
                    );
                    return t.coachId === user.uid ? (
                      <Link key={t.id} href={`/${locale}/teams/${t.id}`}>{inner}</Link>
                    ) : (
                      <div key={t.id}>{inner}</div>
                    );
                  })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="coaches" className="pt-5 space-y-6">
            <div className="bg-card border border-border rounded-2xl p-5">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-4">Pozvat trenéry</h3>
              <InvitePanel
                kind="club"
                id={club.id}
                code={club.inviteCode}
                locale={locale}
                onChange={(code) => setClub({ ...club, inviteCode: code })}
              />
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Trenéři klubu ({coaches.length})</h3>
              {coaches.length === 0 ? (
                <p className="text-sm text-muted-foreground">Zatím se nikdo nepřipojil.</p>
              ) : (
                coaches.map((uid) => (
                  <div key={uid} className="flex items-center gap-3 p-3 rounded-xl border border-border">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">{club.memberNames?.[uid] ?? "Trenér"}</p>
                      <p className="text-xs text-muted-foreground">
                        {teamsByCoach(uid).map((t) => t.name).join(", ") || "zatím žádný tým v klubu"}
                      </p>
                    </div>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => removeCoach(uid)} aria-label="Odebrat trenéra">
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="seasons" className="pt-5 space-y-4">
            <p className="text-sm text-muted-foreground">
              Sezóny klubu se trenérům nabízejí při zakládání týmu, takže týmy jedné sezóny mají stejné označení.
            </p>
            <div className="flex gap-2 max-w-sm">
              <Input value={season} onChange={(e) => setSeason(e.target.value)} placeholder="2026/27" maxLength={7} />
              <Button onClick={addSeason} className="gap-1.5 shrink-0">
                <Plus className="h-4 w-4" />
                Přidat
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {(club.seasons ?? []).map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm">
                  <CalendarDays className="h-3.5 w-3.5 text-primary" />
                  {s}
                  <span className="text-xs text-muted-foreground">({teams.filter((t) => t.season === s).length} týmů)</span>
                  <button
                    type="button"
                    onClick={() => handleUpdate({ seasons: (club.seasons ?? []).filter((x) => x !== s) })}
                    className="text-muted-foreground hover:text-destructive"
                    aria-label={`Odebrat sezónu ${s}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="details" className="pt-5">
            <ClubForm initialData={club} onSubmit={handleUpdate} />
          </TabsContent>

          <TabsContent value="branding" className="pt-5">
            {effectiveTier(user) === "club" ? (
              <ClubBrandingEditor club={club} onUpdate={handleUpdate} />
            ) : (
              <div className="rounded-xl border border-border bg-muted/30 p-6 text-center space-y-3">
                <Building2 className="h-8 w-8 text-muted-foreground mx-auto" />
                <p className="font-semibold">Branding je dostupný v plánu Klub</p>
                <p className="text-sm text-muted-foreground">Nahrajte logo klubu a nastavte vlastní barvy karet.</p>
                <button onClick={() => router.push(`/${locale}/settings/subscription`)} className="text-sm text-primary underline underline-offset-2">
                  Upgradovat plán →
                </button>
              </div>
            )}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
