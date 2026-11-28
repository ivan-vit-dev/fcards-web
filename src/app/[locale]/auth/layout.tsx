"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import { afterSignIn } from "@/hooks/use-auth-forms";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuthStore();
  const router = useRouter();
  const params = useParams();
  const locale = (params?.locale as string) ?? "cs";

  useEffect(() => {
    // Signed in → go where the user was heading (?next=, e.g. a team invite), else the dashboard.
    if (!loading && user) {
      router.replace(afterSignIn(locale));
    }
  }, [user, loading, router, locale]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center app-ambient">
        <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  if (user) return null;

  return (
    <main className="min-h-screen flex items-center justify-center app-ambient p-4">
      <div className="w-full max-w-md space-y-2">
        <Link href={`/${locale}`} className="flex flex-col items-center gap-3 mb-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon.svg" alt="" className="h-14 w-14 rounded-2xl shadow-lg" />
          <span className="font-display text-2xl tracking-wide">
            Fotbalové <span className="gradient-text">Kartičky</span>
          </span>
        </Link>
        {children}
      </div>
    </main>
  );
}
