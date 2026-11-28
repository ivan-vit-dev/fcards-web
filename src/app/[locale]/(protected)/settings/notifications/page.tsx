"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, BellRing, BellOff, Loader2, Send } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAuthStore } from "@/store/authStore";
import { sendTestNotification, setNotificationPref } from "@/lib/firebaseServices";
import { disablePush, enablePush, isPushOnHere, pushState, type PushState } from "@/hooks/use-fcm";
import type { NotificationType, UserRole } from "@/types";

const TYPES: { type: NotificationType; title: string; description: string; roles?: UserRole[] }[] = [
  { type: "childCard", title: "Nová kartička dítěte", description: "Trenér vytvořil kartičku vašemu dítěti.", roles: ["parent"] },
  { type: "guardianJoined", title: "Rodič se připojil", description: "Rodič hráče se připojil přes pozvánku týmu.", roles: ["coach", "clubAdmin"] },
  { type: "consentChanged", title: "Souhlas se zveřejněním", description: "Rodič povolil nebo odvolal zveřejnění kartiček.", roles: ["coach", "clubAdmin"] },
  { type: "clubJoined", title: "Nový trenér v klubu", description: "Trenér se připojil ke klubu přes pozvánku.", roles: ["clubAdmin"] },
  { type: "aiDone", title: "AI úprava hotová", description: "Úprava v AI Studiu doběhla (i když jste odešli jinam)." },
  { type: "moderation", title: "Skrytý obsah", description: "Vaše veřejná kartička nebo profil byly po nahlášení skryty." },
];

export default function NotificationSettingsPage() {
  const { user, setUser } = useAuthStore();
  const locale = (useParams()?.locale as string) ?? "cs";
  const [state, setState] = useState<PushState>(() => pushState());
  const [onHere, setOnHere] = useState(() => isPushOnHere());
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  if (!user) return null;

  const turnOn = async () => {
    setBusy(true);
    const result = await enablePush(user.uid);
    setState(result);
    setOnHere(isPushOnHere());
    setBusy(false);
    if (result === "granted" && isPushOnHere()) toast.success("Notifikace jsou na tomto zařízení zapnuté.");
  };

  const turnOff = async () => {
    setBusy(true);
    await disablePush(user.uid);
    setOnHere(false);
    setBusy(false);
    toast.success("Na tomto zařízení už notifikace chodit nebudou.");
  };

  const togglePref = async (type: NotificationType, on: boolean) => {
    const prev = user.notificationPrefs ?? {};
    setUser({ ...user, notificationPrefs: { ...prev, [type]: on } });
    try {
      await setNotificationPref(user.uid, type, on);
    } catch {
      setUser({ ...user, notificationPrefs: prev });
      toast.error("Nepodařilo se uložit.");
    }
  };

  const test = async () => {
    setTesting(true);
    try {
      const { devices } = await sendTestNotification();
      toast.success(
        devices
          ? `Odesláno na ${devices} ${devices === 1 ? "zařízení" : "zařízení"}. Najdete ji i ve zvonečku.`
          : "Žádné zařízení nemá notifikace zapnuté. Zpráva je jen ve zvonečku."
      );
    } catch {
      toast.error("Odeslání se nepodařilo.");
    } finally {
      setTesting(false);
    }
  };

  // Show the types relevant to the user's role first; the rest stays available.
  const relevant = TYPES.filter((t) => !t.roles || t.roles.includes(user.role) || user.role === "superAdmin");

  return (
    <div className="p-6 max-w-xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href={`/${locale}/settings`}>
          <Button variant="ghost" size="icon" className="h-9 w-9">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-xl font-bold">Notifikace</h1>
          <p className="text-sm text-muted-foreground">Co vám dáme vědět a kam</p>
        </div>
      </div>

      <section className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <div className="flex items-start gap-3">
          {onHere ? <BellRing className="h-5 w-5 text-primary shrink-0" /> : <BellOff className="h-5 w-5 text-muted-foreground shrink-0" />}
          <div className="flex-1 text-sm">
            <p className="font-medium">Notifikace na tomto zařízení</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {state === "unsupported"
                ? "Tento prohlížeč notifikace nepodporuje. Na iPhonu fungují po přidání aplikace na plochu (Sdílet → Přidat na plochu)."
                : state === "denied"
                  ? "Notifikace jsou v prohlížeči zablokované. Povolte je v nastavení webu (ikona zámku vedle adresy) a zkuste to znovu."
                  : onHere
                    ? "Zapnuto. Zprávy přijdou, i když aplikaci nemáte otevřenou."
                    : "Vypnuto. Novinky uvidíte jen ve zvonečku v aplikaci."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {state !== "unsupported" && !onHere && (
            <Button onClick={turnOn} disabled={busy || state === "denied"} className="gap-1.5">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
              Zapnout notifikace
            </Button>
          )}
          {onHere && (
            <Button variant="outline" onClick={turnOff} disabled={busy} className="gap-1.5">
              <BellOff className="h-4 w-4" />
              Vypnout na tomto zařízení
            </Button>
          )}
          <Button variant="ghost" onClick={test} disabled={testing} className="gap-1.5">
            {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Poslat zkušební
          </Button>
        </div>
      </section>

      <section className="space-y-2">
        <div>
          <h2 className="text-sm font-semibold">Co posílat</h2>
          <p className="text-xs text-muted-foreground">
            Vypnuté typy nepřijdou jako notifikace na zařízení; ve zvonečku v aplikaci je uvidíte vždy.
          </p>
        </div>
        {relevant.map((t) => (
          <div key={t.type} className="flex items-center justify-between gap-4 rounded-xl border border-border p-3">
            <div>
              <p className="text-sm font-medium">{t.title}</p>
              <p className="text-xs text-muted-foreground">{t.description}</p>
            </div>
            <Switch
              checked={user.notificationPrefs?.[t.type] !== false}
              onCheckedChange={(v) => togglePref(t.type, v)}
              aria-label={t.title}
            />
          </div>
        ))}
      </section>
    </div>
  );
}
