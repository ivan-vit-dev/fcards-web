"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";

/**
 * Call-to-action buttons on public pages that know whether the visitor is signed in.
 * Auth lives only in the browser, so the server-rendered page can't decide this itself.
 * While auth is still loading the buttons keep their space but stay invisible (no flash of
 * "Přihlásit se" for someone who is already signed in).
 *
 * - variant "hero": primary + secondary button (sign up / sign in, or "go to the app")
 * - variant "single": one full-width button with `label` for visitors (pricing cards)
 */
export function AuthCta({
  locale = "cs",
  variant = "hero",
  label = "Začít zdarma",
  highlight = true,
  className,
}: {
  locale?: string;
  variant?: "hero" | "single";
  label?: string;
  highlight?: boolean;
  className?: string;
}) {
  const { user, loading } = useAuthStore();
  const hidden = loading ? "invisible" : "";

  if (variant === "single") {
    return (
      <Link href={user ? `/${locale}/dashboard` : `/${locale}/auth/register`} className={cn("block", hidden, className)}>
        <Button className="w-full" variant={highlight ? "default" : "outline"}>
          {user ? "Přejít do aplikace" : label}
        </Button>
      </Link>
    );
  }

  return (
    <div className={cn("flex flex-col sm:flex-row gap-3", hidden, className)}>
      {user ? (
        <Link href={`/${locale}/dashboard`}>
          <Button size="lg" className="w-full sm:w-auto gap-2">
            Přejít do aplikace <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      ) : (
        <>
          <Link href={`/${locale}/auth/register`}>
            <Button size="lg" className="w-full sm:w-auto gap-2">
              Začít zdarma <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href={`/${locale}/auth/login`}>
            <Button variant="outline" size="lg" className="w-full sm:w-auto">
              Přihlásit se
            </Button>
          </Link>
        </>
      )}
    </div>
  );
}
