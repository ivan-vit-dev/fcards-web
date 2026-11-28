"use client";

import { useState } from "react";
import { useAuthStore } from "@/store/authStore";
import { useRouter, useParams } from "next/navigation";
import { CreditCard, Building2, Shield, ChevronRight, Lock, Bell } from "lucide-react";
import toast from "react-hot-toast";
import { RolePicker } from "@/components/roles/RolePicker";
import { InstallAppButton } from "@/components/pwa/InstallAppButton";
import { updateUserDoc } from "@/lib/firebaseServices";
import { canManageClub } from "@/lib/roles";
import { SELF_ROLES, type SelfRole } from "@/types";

export default function SettingsPage() {
  const { user, setUser } = useAuthStore();
  const router = useRouter();
  const params = useParams();
  const locale = (params?.locale as string) ?? "cs";
  const [savingRole, setSavingRole] = useState(false);

  if (!user) return null;

  const changeRole = async (role: SelfRole) => {
    if (role === user.role || savingRole) return;
    setSavingRole(true);
    try {
      await updateUserDoc(user.uid, { role });
      setUser({ ...user, role });
      toast.success("Uloženo. Menu a přehled se přizpůsobily.");
    } catch (err) {
      console.warn("[Settings] role", err);
      toast.error("Nepodařilo se uložit.");
    } finally {
      setSavingRole(false);
    }
  };

  const items = [
    {
      icon: CreditCard,
      title: "Předplatné",
      description: "Správa plánu, limitů a funkcí",
      href: `/${locale}/settings/subscription`,
      show: true,
    },
    {
      icon: Bell,
      title: "Notifikace",
      description: "Upozornění na nové kartičky, rodiče, AI úpravy",
      href: `/${locale}/settings/notifications`,
      show: true,
    },
    {
      icon: Lock,
      title: "Soukromí a účet",
      description: "Souhlasy, stažení dat a smazání účtu",
      href: `/${locale}/settings/privacy`,
      show: true,
    },
    {
      icon: Building2,
      title: "Klub",
      description: "Správa klubu, týmů a brandingu",
      href: `/${locale}/settings/club`,
      show: canManageClub(user.role),
    },
    {
      icon: Shield,
      title: "Administrace",
      description: "Správa uživatelů, šablon a platformy",
      href: `/${locale}/admin`,
      show: user.role === "superAdmin",
    },
  ].filter((i) => i.show);

  // An admin keeps the admin role; the picker is for everyone else.
  const selfRole = (SELF_ROLES as readonly string[]).includes(user.role) ? (user.role as SelfRole) : null;

  return (
    <div className="p-6 max-w-xl space-y-6">
      <div>
        <h1 className="text-xl font-bold">Nastavení</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Správa účtu a platformy
        </p>
      </div>

      {user.role !== "superAdmin" && (
        <section className="space-y-2">
          <div>
            <h2 className="text-sm font-semibold">Jak aplikaci používáte</h2>
            <p className="text-xs text-muted-foreground">
              Podle toho se upraví menu a přehled. Data ani oprávnění se nemění.
            </p>
          </div>
          <RolePicker value={selfRole} onChange={changeRole} />
        </section>
      )}

      <div className="space-y-2">
        <InstallAppButton variant="card" />
        {items.map(({ icon: Icon, title, description, href }) => (
          <button
            key={href}
            onClick={() => router.push(href)}
            className="w-full flex items-center gap-4 p-4 rounded-xl border border-border bg-card hover:bg-accent transition-colors text-left group"
          >
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <Icon className="h-5 w-5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm">{title}</p>
              <p className="text-xs text-muted-foreground">{description}</p>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );
}
