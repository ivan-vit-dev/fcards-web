"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Building2,
  CreditCard,
  HeartHandshake,
  Settings2,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { cs } from "date-fns/locale";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getNotifications, markNotificationsRead } from "@/lib/firebaseServices";
import { cn } from "@/lib/utils";
import type { AppNotification } from "@/types";

const ICON: Record<AppNotification["type"], LucideIcon> = {
  childCard: CreditCard,
  guardianJoined: HeartHandshake,
  consentChanged: ShieldCheck,
  clubJoined: Building2,
  aiDone: Sparkles,
  moderation: TriangleAlert,
  test: Bell,
};

/**
 * Inbox in the top bar. No realtime listener (project rule): it refreshes on load, when the
 * window regains focus, when a push arrives while the app is open, and when opened.
 */
export function NotificationBell({ uid, locale }: { uid: string; locale: string }) {
  const router = useRouter();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    getNotifications(uid)
      .then(setItems)
      .catch((err) => console.warn("[NotificationBell]", err));
  }, [uid]);

  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    window.addEventListener("fk-notification", load);
    return () => {
      window.removeEventListener("focus", load);
      window.removeEventListener("fk-notification", load);
    };
  }, [load]);

  const unread = items.filter((n) => !n.read);

  const onOpenChange = (o: boolean) => {
    setOpen(o);
    if (o) load();
    // Opening the inbox counts as reading it.
    if (!o && unread.length) {
      markNotificationsRead(uid, unread.map((n) => n.id)).catch(() => {});
      setItems((list) => list.map((n) => ({ ...n, read: true })));
    }
  };

  const go = (path: string) => {
    onOpenChange(false);
    router.push(`/${locale}${path}`);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        className="relative h-8 w-8 rounded-md flex items-center justify-center hover:bg-accent outline-none cursor-pointer"
        aria-label={unread.length ? `Notifikace, ${unread.length} nepřečtených` : "Notifikace"}
      >
        <Bell className="h-4 w-4" />
        {unread.length > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
            {unread.length > 9 ? "9+" : unread.length}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0 gap-0">
        <div className="flex items-center justify-between px-3 py-2 border-b border-border">
          <p className="text-sm font-semibold">Notifikace</p>
          <button
            type="button"
            onClick={() => go("/settings/notifications")}
            className="text-muted-foreground hover:text-foreground"
            aria-label="Nastavení notifikací"
          >
            <Settings2 className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-96 overflow-y-auto">
          {items.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Zatím tu nic není.</p>
          ) : (
            items.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => go(n.path)}
                className={cn(
                  "w-full flex gap-3 px-3 py-2.5 text-left hover:bg-muted/50 border-b border-border last:border-0",
                  !n.read && "bg-primary/5"
                )}
              >
                {(() => {
                  const Icon = ICON[n.type] ?? Bell;
                  return (
                    <span className="h-8 w-8 shrink-0 rounded-lg bg-muted flex items-center justify-center text-primary" aria-hidden>
                      <Icon className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                  );
                })()}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{n.title}</span>
                  <span className="block text-xs text-muted-foreground line-clamp-2">{n.body}</span>
                  {n.createdAt && (
                    <span className="block text-[10px] text-muted-foreground mt-0.5">
                      {formatDistanceToNow(n.createdAt.toDate(), { addSuffix: true, locale: cs })}
                    </span>
                  )}
                </span>
                {!n.read && <span className="h-2 w-2 rounded-full bg-primary mt-1.5 shrink-0" />}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
