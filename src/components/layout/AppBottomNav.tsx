"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  CreditCard,
  Sparkles,
  Trophy,
  Building2,
  Shield,
  HeartHandshake,
  UsersRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import type { UserRole } from "@/types";

const dashboard = { href: "/dashboard", label: "Přehled", icon: LayoutDashboard };
const players = { href: "/players", label: "Hráči", icon: Users };
const cards = { href: "/cards", label: "Kartičky", icon: CreditCard };
const studio = { href: "/studio", label: "Studio", icon: Sparkles };
const achievements = { href: "/achievements", label: "Úspěchy", icon: Trophy };
const children = { href: "/children", label: "Děti", icon: HeartHandshake };
const teams = { href: "/teams", label: "Týmy", icon: UsersRound };

// Five slots on a phone: each role gets the pages it uses most.
const BY_ROLE: Partial<Record<UserRole, (typeof dashboard)[]>> = {
  parent: [dashboard, children, cards, studio, achievements],
  coach: [dashboard, teams, players, cards, studio],
  clubAdmin: [dashboard, teams, players, cards],
};
const DEFAULT = [dashboard, players, cards, studio, achievements];

export function AppBottomNav() {
  const pathname = usePathname();
  const params = useParams();
  const locale = (params?.locale as string) ?? "cs";
  const role = useAuthStore((s) => s.user?.role);
  const items = (role && BY_ROLE[role]) || DEFAULT;

  const roleItem =
    role === "superAdmin"
      ? { href: "/admin", label: "Admin", icon: Shield }
      : role === "clubAdmin"
      ? { href: "/settings/club", label: "Klub", icon: Building2 }
      : null;
  const visibleItems = roleItem ? [...items, roleItem] : items;

  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
      <div className="flex items-center justify-around h-16 px-2">
        {visibleItems.map(({ href, label, icon: Icon }) => {
          const fullHref = `/${locale}${href}`;
          const active = pathname.startsWith(fullHref);
          return (
            <Link
              key={href}
              href={fullHref}
              className={cn(
                "flex flex-col items-center gap-1 px-3 py-1 rounded-lg transition-colors min-w-0",
                active
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className={cn("h-5 w-5", active && "stroke-[2.5]")} />
              <span className="text-[10px] font-medium truncate">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
