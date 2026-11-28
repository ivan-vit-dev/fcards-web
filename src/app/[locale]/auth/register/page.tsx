"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useLoginForm, useRegisterForm } from "@/hooks/use-auth-forms";
import { GoogleIcon } from "@/components/auth/GoogleIcon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConsentFields } from "@/components/legal/ConsentFields";
import { RolePicker } from "@/components/roles/RolePicker";

export default function RegisterPage() {
  const { form, onSubmit, loading, consent, role } = useRegisterForm();
  const { loginWithGoogle, loading: googleLoading } = useLoginForm();
  const locale = (useParams()?.locale as string) ?? "cs";
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = form;

  return (
    <div className="bg-card border border-border rounded-2xl p-8 shadow-sm space-y-6">
      <div className="text-center">
        <h1 className="text-xl font-bold font-display">Vytvořit účet</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Začněte sbírat své fotbalové kartičky
        </p>
      </div>

      {/* Google sign-up: the account is created on first sign-in; role and consents are then
          asked by ConsentGate. */}
      <Button variant="outline" className="w-full gap-2" onClick={loginWithGoogle} disabled={loading || googleLoading} type="button">
        <GoogleIcon className="h-4 w-4" />
        Registrovat se přes Google
      </Button>

      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-card px-2 text-muted-foreground">nebo e-mailem</span>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="displayName">Jméno</Label>
          <Input
            id="displayName"
            type="text"
            autoComplete="name"
            placeholder="Jan Novák"
            {...register("displayName")}
          />
          {errors.displayName && (
            <p className="text-destructive text-xs">{errors.displayName.message}</p>
          )}
        </div>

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
          <Label htmlFor="password">Heslo</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            placeholder="Minimálně 6 znaků"
            {...register("password")}
          />
          {errors.password && (
            <p className="text-destructive text-xs">{errors.password.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">Potvrdit heslo</Label>
          <Input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            {...register("confirmPassword")}
          />
          {errors.confirmPassword && (
            <p className="text-destructive text-xs">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label>Jak budete aplikaci používat?</Label>
          <RolePicker value={role.value} onChange={role.onChange} />
          <p className="text-xs text-muted-foreground">Kdykoli to změníte v Nastavení.</p>
          {role.error && <p className="text-destructive text-xs">{role.error}</p>}
        </div>

        <ConsentFields {...consent} />

        <Button type="submit" className="w-full" disabled={loading || consent.age === "under15"}>
          {loading ? "Vytváření účtu..." : "Registrovat se"}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Již máte účet?{" "}
        <Link
          href={`/${locale}/auth/login`}
          onClick={(e) => {
            if (window.location.search) {
              e.preventDefault();
              window.location.assign(`/${locale}/auth/login${window.location.search}`);
            }
          }}
          className="text-primary hover:underline font-medium"
        >
          Přihlásit se
        </Link>
      </p>
    </div>
  );
}
