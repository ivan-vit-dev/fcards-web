"use client";

import { ModerationNotice } from "@/components/moderation/ModerationNotice";
import { canPublish } from "@/lib/firebaseServices";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { FormField, RequiredNote, fieldA11y } from "@/components/forms/FormField";
import { intField, todayISO } from "@/lib/validation";
import { PhotoUpload } from "./PhotoUpload";
import { COUNTRIES, Flag, countryName } from "@/components/card/Flag";
import type { Player, PlayerPosition } from "@/types";
import toast from "react-hot-toast";

const POSITIONS: PlayerPosition[] = ["goalkeeper", "defender", "midfielder", "forward"];

const positionLabels: Record<PlayerPosition, string> = {
  goalkeeper: "Brankář",
  defender: "Obránce",
  midfielder: "Záložník",
  forward: "Útočník",
};

const OLDEST_BIRTH_YEAR = new Date().getFullYear() - 80;

const schema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Zadejte jméno hráče.")
    .min(2, "Jméno musí mít alespoň 2 znaky.")
    .max(40, "Jméno může mít nejvýše 40 znaků.")
    .regex(
      /^\p{L}[\p{L} .'-]*$/u,
      "Jméno může obsahovat jen písmena, mezery, tečku, pomlčku a apostrof."
    ),
  position: z.enum(POSITIONS, { error: "Vyberte pozici hráče." }),
  jerseyNumber: intField({
    min: 1,
    max: 99,
    rangeMessage: "Číslo dresu musí být celé číslo od 1 do 99.",
  }),
  dateOfBirth: z
    .string()
    .refine((v) => v === "" || !Number.isNaN(Date.parse(v)), "Zadejte platné datum.")
    .refine((v) => v === "" || v <= todayISO(), "Datum narození nemůže být v budoucnosti.")
    .refine(
      (v) => v === "" || Number(v.slice(0, 4)) >= OLDEST_BIRTH_YEAR,
      "Zkontrolujte prosím rok narození."
    ),
  nationality: z.string(),
  isPublic: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

interface PlayerFormProps {
  userId: string;
  player?: Player;
  onSubmit: (data: Partial<Player>) => Promise<void>;
  /** Persists the photo right after upload (edit mode), so it isn't lost without "Save". */
  onPhotoUpload?: (url: string) => Promise<void>;
}

export function PlayerForm({ userId, player, onSubmit, onPhotoUpload }: PlayerFormProps) {
  const [photoURL, setPhotoURL] = useState<string | undefined>(player?.photoURL);
  const [saving, setSaving] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      displayName: player?.displayName ?? "",
      position: player?.position,
      jerseyNumber: player?.jerseyNumber?.toString() ?? "",
      dateOfBirth: player?.dateOfBirth ?? "",
      nationality: player?.nationality ?? "CZ",
      isPublic: player?.isPublic ?? false,
    },
  });

  const displayName = watch("displayName");

  const handleFormSubmit = async (values: FormValues) => {
    setSaving(true);
    try {
      await onSubmit({
        displayName: values.displayName,
        position: values.position,
        jerseyNumber: values.jerseyNumber ? Number(values.jerseyNumber) : undefined,
        dateOfBirth: values.dateOfBirth || undefined,
        nationality: values.nationality,
        isPublic: values.isPublic,
        photoURL,
      });
    } catch (err) {
      console.warn("[PlayerForm]", err);
      toast.error("Hráče se nepodařilo uložit. Zkuste to prosím znovu.");
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (url: string) => {
    setPhotoURL(url);
    if (!onPhotoUpload) return;
    try {
      await onPhotoUpload(url);
      toast.success("Fotka uložena.");
    } catch (err) {
      console.warn("[PlayerForm] photo", err);
      toast.error("Fotku se nepodařilo uložit. Klikněte prosím na Uložit.");
    }
  };

  const onInvalid = () => toast.error("Zkontrolujte prosím zvýrazněná pole.");

  return (
    <form onSubmit={handleSubmit(handleFormSubmit, onInvalid)} noValidate className="space-y-6">
      <div className="flex justify-center">
        <PhotoUpload
          userId={userId}
          currentPhotoURL={photoURL}
          displayName={displayName}
          onUpload={handlePhotoUpload}
        />
      </div>

      <div className="space-y-5">
        <FormField
          id="displayName"
          label="Jméno a příjmení"
          required
          hint="Zobrazí se na kartičce hráče."
          error={errors.displayName?.message}
        >
          <Input
            {...register("displayName")}
            {...fieldA11y("displayName", errors.displayName?.message, true)}
            placeholder="např. Jan Novák"
            autoComplete="off"
            maxLength={40}
            autoFocus={!player}
          />
        </FormField>

        <FormField
          id="position"
          label="Pozice"
          required
          hint="Podle pozice se počítají statistiky a styl kartičky."
          error={errors.position?.message}
        >
          <Controller
            control={control}
            name="position"
            render={({ field }) => (
              <Select
                value={field.value ?? null}
                onValueChange={(v) => {
                  field.onChange(v);
                  field.onBlur();
                }}
              >
                <SelectTrigger
                  className="w-full"
                  onBlur={field.onBlur}
                  {...fieldA11y("position", errors.position?.message, true)}
                >
                  <SelectValue>
                    {(value: PlayerPosition | null) =>
                      value ? positionLabels[value] : "Vyberte pozici"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {POSITIONS.map((pos) => (
                    <SelectItem key={pos} value={pos}>
                      {positionLabels[pos]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </FormField>

        <FormField id="nationality" label="Národnost" hint="Vlajka se zobrazí dole na kartičce.">
          <Controller
            control={control}
            name="nationality"
            render={({ field }) => (
              <Select value={field.value} onValueChange={(v) => field.onChange(v)}>
                <SelectTrigger className="w-full" {...fieldA11y("nationality", undefined, true)}>
                  <SelectValue>
                    {(value: string) => (
                      <span className="flex items-center gap-2">
                        <Flag code={value} style={{ width: 20, borderRadius: 2 }} />
                        {countryName(value)}
                      </span>
                    )}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {COUNTRIES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      <span className="flex items-center gap-2">
                        <Flag code={c.code} style={{ width: 20, borderRadius: 2 }} />
                        {c.nameCs}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <FormField
            id="jerseyNumber"
            label="Číslo dresu"
            optional
            error={errors.jerseyNumber?.message}
          >
            <Input
              {...register("jerseyNumber")}
              {...fieldA11y("jerseyNumber", errors.jerseyNumber?.message)}
              inputMode="numeric"
              placeholder="1–99"
              maxLength={2}
            />
          </FormField>

          <FormField
            id="dateOfBirth"
            label="Datum narození"
            optional
            error={errors.dateOfBirth?.message}
          >
            <Input
              type="date"
              max={todayISO()}
              {...register("dateOfBirth")}
              {...fieldA11y("dateOfBirth", errors.dateOfBirth?.message)}
            />
          </FormField>
        </div>

        <Controller
          control={control}
          name="isPublic"
          render={({ field }) => (
            <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-4">
              <div>
                <Label htmlFor="isPublic" className="text-sm font-medium">
                  Veřejný profil
                </Label>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Profil se jménem, fotkou a statistikami uvidí kdokoli s odkazem. Je-li hráči méně
                  než 15 let, zveřejnění musí schválit rodič nebo zákonný zástupce.
                </p>
                {!canPublish(player) && !field.value && (
                  <p className="text-xs text-primary mt-1">
                    Hráč má připojené rodiče: zveřejnit jde až s jejich souhlasem (rodič ho dá v sekci Moje děti).
                  </p>
                )}
              </div>
              <Switch
                id="isPublic"
                checked={field.value}
                disabled={player?.moderation?.hidden || (!field.value && !canPublish(player))}
                onCheckedChange={field.onChange}
              />
            </div>
          )}
        />
        {player?.moderation?.hidden && <ModerationNotice what="Profil" reason={player.moderation.reason} />}
      </div>

      <RequiredNote />

      <Button type="submit" className="w-full" disabled={saving}>
        {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
        {player ? "Uložit změny" : "Vytvořit hráče"}
      </Button>
    </form>
  );
}
