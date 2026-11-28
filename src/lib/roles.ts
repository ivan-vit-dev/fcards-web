// How a user uses the app. The role shapes the menu and the dashboard; permissions never
// depend on it — they follow relationships (the team's coach, a child's parent, the club's
// owner), so picking a role grants nothing by itself. Users pick it themselves; superAdmin is
// assigned only by an admin (firestore.rules → isSelfRole).

import { Building2, ClipboardList, HeartHandshake, Volleyball, type LucideIcon } from "lucide-react";
import type { SelfRole, UserRole } from "@/types";

export interface RoleInfo {
  nameCs: string;
  descriptionCs: string;
  icon: LucideIcon;
}

export const ROLE_INFO: Record<SelfRole, RoleInfo> = {
  player: {
    nameCs: "Hráč",
    descriptionCs: "Tvořím kartičky sobě: svůj profil, zápasy a sbírku.",
    icon: Volleyball,
  },
  parent: {
    nameCs: "Rodič",
    descriptionCs: "Mám dítě v týmu. Připojím se k němu přes pozvánku od trenéra, nebo mu kartičky tvořím sám.",
    icon: HeartHandshake,
  },
  coach: {
    nameCs: "Trenér",
    descriptionCs: "Vedu tým: soupiska, zápasy, statistiky a kartičky pro celý tým. Zvu rodiče.",
    icon: ClipboardList,
  },
  clubAdmin: {
    nameCs: "Klub",
    descriptionCs: "Spravuji klub s více týmy: zvu trenéry, mám přehled o všech týmech, logo a barvy klubu.",
    icon: Building2,
  },
};

export const ROLE_LABELS: Record<UserRole, string> = {
  guest: "Host",
  player: ROLE_INFO.player.nameCs,
  parent: ROLE_INFO.parent.nameCs,
  coach: ROLE_INFO.coach.nameCs,
  clubAdmin: ROLE_INFO.clubAdmin.nameCs,
  superAdmin: "Administrátor",
};

/** Club management is for club roles (and admins). */
export const canManageClub = (role: UserRole | undefined) => role === "clubAdmin" || role === "superAdmin";
