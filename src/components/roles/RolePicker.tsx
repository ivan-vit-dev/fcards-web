"use client";

import { cn } from "@/lib/utils";
import { ROLE_INFO } from "@/lib/roles";
import { SELF_ROLES, type SelfRole } from "@/types";

interface RolePickerProps {
  value: SelfRole | null;
  onChange: (role: SelfRole) => void;
  compact?: boolean;
}

/** "How will you use the app?" — four cards; picking one grants no permissions by itself. */
export function RolePicker({ value, onChange, compact }: RolePickerProps) {
  return (
    <div role="radiogroup" aria-label="Jak budete aplikaci používat" className={cn("grid gap-2", compact ? "grid-cols-2" : "sm:grid-cols-2")}>
      {SELF_ROLES.map((role) => {
        const info = ROLE_INFO[role];
        const active = value === role;
        return (
          <button
            key={role}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(role)}
            className={cn(
              "flex items-start gap-3 rounded-xl border-2 p-3 text-left transition-colors",
              active ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"
            )}
          >
            <span
              className={cn(
                "h-8 w-8 shrink-0 rounded-lg flex items-center justify-center transition-colors",
                active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
              )}
              aria-hidden
            >
              <info.icon className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{info.nameCs}</span>
              {!compact && <span className="block text-xs text-muted-foreground mt-0.5">{info.descriptionCs}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
