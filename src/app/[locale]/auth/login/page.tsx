"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useLoginForm } from "@/hooks/use-auth-forms";
import { GoogleIcon } from "@/components/auth/GoogleIcon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  const { form, onSubmit, loginWithGoogle, loading } = useLoginForm();
  const locale = (useParams()?.locale as string) ?? "cs";
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = form;

  return (
    <div className="bg-card border border-border rounded-2xl p-8 shadow-sm space-y-6">
      <div className="text-center">
        <h1 className="text-xl font-bold font-display">Přihlásit se</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Přihlaste se ke svému účtu
        </p>
      </div>

      <Button
        variant="outline"
        className="w-full gap-2"
        onClick={loginWithGoogle}
        disabled={loading}
        type="button"
      >
        <GoogleIcon className="h-4 w-4" />
        Přihlásit se přes Google
      </Button>

      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-card px-2 text-muted-foreground">nebo</span>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">E-mail</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="vas@email.cz"
            {...register("email")}
          />
          {errors.email && (
            <p className="text-destructive text-xs">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Heslo</Label>
            <Link
              href={`/${locale}/auth/reset`}
              className="text-xs text-muted-foreground hover:text-primary transition-colors"
            >
              Zapomenuté heslo?
            </Link>
          </div>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            {...register("password")}
          />
          {errors.password && (
            <p className="text-destructive text-xs">{errors.password.message}</p>
          )}
        </div>

        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Přihlašování..." : "Přihlásit se"}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Nemáte účet?{" "}
        <Link
          href={`/${locale}/auth/register`}
          // Keep ?next= (e.g. a team invite) when switching to sign-up.
          onClick={(e) => {
            if (window.location.search) {
              e.preventDefault();
              window.location.assign(`/${locale}/auth/register${window.location.search}`);
            }
          }}
          className="text-primary hover:underline font-medium"
        >
          Registrovat se
        </Link>
      </p>
    </div>
  );
}

