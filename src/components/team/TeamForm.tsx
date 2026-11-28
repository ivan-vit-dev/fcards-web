"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, RequiredNote, fieldA11y } from "@/components/forms/FormField";
import { currentSeason, seasonField } from "@/lib/validation";
import { PhotoUpload } from "@/components/player/PhotoUpload";
import { TeamCrest } from "@/components/card/TeamCrest";
import { useAuthStore } from "@/store/authStore";
import { getMyClubs } from "@/lib/firebaseServices";
import type { Club, Team } from "@/types";
import toast from "react-hot-toast";

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Zadejte název týmu.")
    .min(2, "Název musí mít alespoň 2 znaky.")
    .max(60, "Název může mít nejvýše 60 znaků."),
  season: seasonField,
  ageGroup: z.string().trim().max(30, "Kategorie může mít nejvýše 30 znaků."),
  primaryColor: z.string().regex(/^#[0-9a-f]{6}$/i, "Zvolte barvu."),
});

type FormValues = z.infer<typeof schema>;

interface TeamFormProps {
  team?: Team;
  onSubmit: (data: Partial<Team>) => Promise<void>;
}

export function TeamForm({ team, onSubmit }: TeamFormProps) {
  const [saving, setSaving] = useState(false);
  const [logoURL, setLogoURL] = useState<string | undefined>(team?.logoURL);
  const uid = useAuthStore((s) => s.user?.uid);
  // Clubs the coach owns or joined through a club invite; a team can belong to one of them.
  const [clubs, setClubs] = useState<Club[]>([]);
  const [clubId, setClubId] = useState<string>(team?.clubId ?? "");
  useEffect(() => {
    if (!uid) return;
    getMyClubs(uid)
      .then((list) => {
        setClubs(list);
        // New team: preselect the club from ?clubId= (club page → "Založit tým v klubu"),
        // or the only club the user has.
        if (!team) {
          const wanted = new URLSearchParams(window.location.search).get("clubId");
          const pick = list.find((c) => c.id === wanted) ?? (list.length === 1 ? list[0] : undefined);
          if (pick) setClubId(pick.id);
        }
      })
      .catch((err) => console.warn("[TeamForm] clubs", err));
  }, [uid, team]);
  const role = useAuthStore((s) => s.user?.role);
  const locale = (useParams()?.locale as string) ?? "cs";
  const clubSeasons = clubs.find((c) => c.id === clubId)?.seasons ?? [];

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      name: team?.name ?? "",
      season: team?.season ?? currentSeason(),
      ageGroup: team?.ageGroup ?? "",
      primaryColor: team?.primaryColor ?? "#1e3a8a",
    },
  });
  const [name, primaryColor] = watch(["name", "primaryColor"]);

  const handleFormSubmit = async (values: FormValues) => {
    setSaving(true);
    try {
      await onSubmit({
        name: values.name,
        season: values.season.trim(),
        ageGroup: values.ageGroup || undefined,
        primaryColor: values.primaryColor,
        logoURL,
        ...(clubs.length || team?.clubId ? { clubId: clubId || undefined } : {}),
      });
    } catch (err) {
      console.warn("[TeamForm]", err);
      toast.error("Tým se nepodařilo uložit. Zkuste to prosím znovu.");
    } finally {
      setSaving(false);
    }
  };

  const onInvalid = () => toast.error("Zkontrolujte prosím zvýrazněná pole.");

  return (
    <form onSubmit={handleSubmit(handleFormSubmit, onInvalid)} noValidate className="space-y-5">
      <FormField
        id="team-name"
        label="Název týmu"
        required
        hint="Pod tímto názvem tým uvidíte v aplikaci i na kartičkách."
        error={errors.name?.message}
      >
        <Input
          {...register("name")}
          {...fieldA11y("team-name", errors.name?.message, true)}
          placeholder="např. FK Slavoj Praha U12"
          maxLength={60}
          autoFocus={!team}
        />
      </FormField>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <FormField
          id="team-season"
          label="Sezóna"
          required
          hint="Ve tvaru rok/rok, např. 2025/26."
          error={errors.season?.message}
        >
          <Input
            {...register("season")}
            {...fieldA11y("team-season", errors.season?.message, true)}
            placeholder="2025/26"
            maxLength={7}
            list={clubSeasons.length ? "club-seasons" : undefined}
          />
          {clubSeasons.length > 0 && (
            <datalist id="club-seasons">
              {clubSeasons.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          )}
        </FormField>

        <FormField
          id="team-ageGroup"
          label="Věková kategorie"
          optional
          hint="např. U12 nebo Mladší žáci"
          error={errors.ageGroup?.message}
        >
          <Input
            {...register("ageGroup")}
            {...fieldA11y("team-ageGroup", errors.ageGroup?.message, true)}
            placeholder="U12"
            maxLength={30}
          />
        </FormField>
      </div>

      {clubs.length === 0 && !team?.clubId && (role === "clubAdmin" || role === "coach") && (
        <p className="rounded-xl border border-dashed border-border p-3 text-xs text-muted-foreground">
          {role === "clubAdmin" ? (
            <>
              Tým může patřit pod klub. Klub nejdřív založte v{" "}
              <Link href={`/${locale}/settings/club`} className="text-primary hover:underline">
                Nastavení → Klub
              </Link>
              , pak ho tu vyberete.
            </>
          ) : (
            "Patříte pod klub? Požádejte správce klubu o pozvánku pro trenéry – po připojení tu klub vyberete."
          )}
        </p>
      )}

      {(clubs.length > 0 || team?.clubId) && (
        <FormField
          id="team-club"
          label="Klub"
          optional
          hint="Tým uvidí v přehledu i správce klubu. Nabízí se kluby, které vlastníte nebo kterých jste členem."
        >
          <select
            id="team-club"
            value={clubId}
            onChange={(e) => setClubId(e.target.value)}
            className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
          >
            <option value="">Bez klubu</option>
            {clubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </FormField>
      )}

      <div className="rounded-xl border border-border p-4 space-y-4">
        <div>
          <p className="text-sm font-medium">Znak na kartičkách</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Logo týmu se zobrazí dole na kartičkách hráčů. Bez loga se použije štít v barvě týmu.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-6">
          {uid && (
            <PhotoUpload
              userId={uid}
              currentPhotoURL={logoURL}
              displayName={name}
              onUpload={setLogoURL}
              labels={{ upload: "Nahrát logo", change: "Změnit logo" }}
            />
          )}
          <div className="space-y-3">
            <FormField id="team-color" label="Barva týmu" error={errors.primaryColor?.message}>
              <input
                type="color"
                {...register("primaryColor")}
                {...fieldA11y("team-color", errors.primaryColor?.message)}
                className="h-10 w-16 cursor-pointer rounded-md border border-border bg-transparent"
              />
            </FormField>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <TeamCrest
                team={{ name: name || "Tým", color: primaryColor, ...(logoURL && { logoUrl: logoURL }) }}
                fallbackColor={primaryColor}
                style={{ width: 32, height: 32 }}
              />
              Náhled znaku
            </div>
          </div>
        </div>
      </div>

      <RequiredNote />

      <Button type="submit" className="w-full" disabled={saving}>
        {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
        {team ? "Uložit změny" : "Vytvořit tým"}
      </Button>
    </form>
  );
}
