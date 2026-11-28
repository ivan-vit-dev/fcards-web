"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Check, Link2, RefreshCw, Ban, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createInvite, revokeInvite } from "@/lib/firebaseServices";
import toast from "react-hot-toast";

interface InvitePanelProps {
  kind: "team" | "club";
  id: string;
  code?: string;
  locale: string;
  onChange: (code: string | undefined) => void;
}

const TEXT = {
  team: {
    intro:
      "Pošlete odkaz rodičům hráčů. Po přihlášení si vyberou své dítě ze soupisky a uvidí jeho kartičky. Zveřejnit kartičky dítěte pak půjde jen s jejich souhlasem.",
    create: "Vytvořit pozvánku pro rodiče",
  },
  club: {
    intro:
      "Pošlete odkaz trenérům klubu. Po připojení mohou své týmy zařadit do klubu a vy uvidíte přehled všech týmů.",
    create: "Vytvořit pozvánku pro trenéry",
  },
};

/** Invite link + QR for a team (parents) or a club (coaches); the code can be replaced or revoked. */
export function InvitePanel({ kind, id, code, locale, onChange }: InvitePanelProps) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const url =
    code && (typeof window !== "undefined" ? `${window.location.origin}/${locale}/join/${code}` : `/${locale}/join/${code}`);

  const run = async (action: "create" | "revoke") => {
    setBusy(true);
    try {
      if (action === "create") onChange(await createInvite(kind, id));
      else {
        await revokeInvite(kind, id);
        onChange(undefined);
      }
    } catch (err) {
      console.warn("[InvitePanel]", err);
      toast.error("Pozvánku se nepodařilo změnit.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Odkaz zkopírován!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Kopírování se nezdařilo.");
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{TEXT[kind].intro}</p>

      {!url ? (
        <Button onClick={() => run("create")} disabled={busy} className="gap-1.5">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
          {TEXT[kind].create}
        </Button>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row gap-4 items-center">
            <div className="bg-white p-3 rounded-xl shadow-sm shrink-0">
              <QRCodeSVG value={url} size={140} />
            </div>
            <div className="space-y-2 w-full min-w-0">
              <p className="text-xs text-muted-foreground">Kód pozvánky</p>
              <p className="font-mono text-2xl font-bold tracking-[0.2em]">{code}</p>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={url}
                  className="flex-1 text-xs bg-muted/40 border border-border rounded-lg px-3 py-2 font-mono text-muted-foreground truncate min-w-0"
                />
                <Button size="sm" variant="outline" className="shrink-0 gap-1.5" onClick={copy}>
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Zkopírováno" : "Kopírovat"}
                </Button>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => run("create")} className="gap-1.5 text-xs">
              <RefreshCw className="h-3.5 w-3.5" />
              Nový kód (starý přestane platit)
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => run("revoke")} className="gap-1.5 text-xs text-destructive hover:text-destructive">
              <Ban className="h-3.5 w-3.5" />
              Zrušit pozvánku
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
