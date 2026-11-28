"use client";

import { useState } from "react";
import { Download, MonitorDown, Share, SquarePlus } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useInstall } from "@/hooks/use-install";
import { cn } from "@/lib/utils";

/**
 * "Nainstalovat aplikaci". `variant="nav"` is a sidebar row shown only when installing is
 * possible; `variant="card"` (Settings) always explains the state, including browsers that
 * can't install apps.
 */
export function InstallAppButton({ variant = "nav", className }: { variant?: "nav" | "card" | "header"; className?: string }) {
  const { state, install } = useInstall();
  const [help, setHelp] = useState(false);

  const onClick = async () => {
    if (state.kind === "available") {
      if (await install()) toast.success("Aplikace je nainstalovaná. Najdete ji mezi aplikacemi.");
      return;
    }
    setHelp(true);
  };

  const guide = (
    <Dialog open={help} onOpenChange={setHelp}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Jak aplikaci nainstalovat</DialogTitle>
        </DialogHeader>
        {state.kind === "ios" ? (
          <ol className="space-y-2 text-sm list-decimal pl-5">
            <li>
              Ve spodní liště Safari klepněte na <Share className="inline h-4 w-4 -mt-0.5" /> <b>Sdílet</b>.
            </li>
            <li>
              Vyberte <SquarePlus className="inline h-4 w-4 -mt-0.5" /> <b>Přidat na plochu</b> a potvrďte <b>Přidat</b>.
            </li>
            <li>Aplikaci pak otevírejte ikonou na ploše (běží přes celou obrazovku a umí notifikace).</li>
          </ol>
        ) : state.kind === "safari-mac" ? (
          <ol className="space-y-2 text-sm list-decimal pl-5">
            <li>
              V menu Safari zvolte <b>Soubor → Přidat do Docku</b> (nebo tlačítko Sdílet → Přidat do Docku).
            </li>
            <li>Aplikace se pak otevírá z Docku ve vlastním okně.</li>
          </ol>
        ) : (
          <div className="space-y-2 text-sm">
            <p>
              Instalaci aplikací podporují <b>Chrome</b> a <b>Microsoft Edge</b> (na počítači i v telefonu). Otevřete
              v nich tuto stránku a v adresním řádku klikněte na ikonu <MonitorDown className="inline h-4 w-4 -mt-0.5" />{" "}
              <b>Nainstalovat</b>, případně v menu ⋮ zvolte <b>Nainstalovat aplikaci</b>.
            </p>
            <p className="text-muted-foreground">Firefox na počítači instalaci webových aplikací nepodporuje.</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );

  if (variant === "header") {
    // Public header: only when one click installs it.
    if (state.kind !== "available") return null;
    return (
      <Button variant="outline" size="sm" onClick={onClick} className={cn("gap-1.5 hidden sm:inline-flex", className)}>
        <Download className="h-3.5 w-3.5" />
        Nainstalovat
      </Button>
    );
  }

  if (variant === "nav") {
    // In the menu only when it actually works with one click (or on iPhone, where it's the way to get push).
    if (state.kind !== "available" && state.kind !== "ios") return null;
    return (
      <>
        <button
          type="button"
          onClick={onClick}
          className={cn(
            "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors w-full text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            className
          )}
        >
          <Download className="h-4 w-4 shrink-0" />
          Nainstalovat aplikaci
        </button>
        {guide}
      </>
    );
  }

  return (
    <div className={cn("flex items-center gap-4 p-4 rounded-xl border border-border bg-card", className)}>
      <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
        <MonitorDown className="h-5 w-5 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm">Aplikace na plochu</p>
        <p className="text-xs text-muted-foreground">
          {state.kind === "installed"
            ? "Aplikace je nainstalovaná a běží ve vlastním okně."
            : "Vlastní okno a ikona na ploše nebo v nabídce Start, rychlé spuštění, notifikace."}
        </p>
      </div>
      {state.kind !== "installed" && (
        <Button size="sm" onClick={onClick} className="gap-1.5 shrink-0">
          <Download className="h-4 w-4" />
          {state.kind === "available" ? "Nainstalovat" : "Jak na to"}
        </Button>
      )}
      {guide}
    </div>
  );
}
