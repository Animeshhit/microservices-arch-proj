"use client";

import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { loginAction, registerAction } from "@/app/actions";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  loginSchema,
  type LoginValues,
  registerSchema,
  type RegisterValues,
} from "@/lib/validation";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [showPassword, setShowPassword] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const isRegister = mode === "register";

  const form = useForm<RegisterValues>({
    resolver: zodResolver(isRegister ? registerSchema : loginSchema) as never,
    defaultValues: {
      name: "",
      email: "",
      password: "",
    },
  });

  const handleSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    setSubmitting(true);

    const result = isRegister
      ? await registerAction(values)
      : await loginAction(values as LoginValues);

    if (!result.ok) {
      setServerError(result.error ?? "Authentication failed");
      setSubmitting(false);
      return;
    }

    router.replace("/feed");
    router.refresh();
  });

  return (
    <div className="glass-panel w-full max-w-md p-6 sm:p-8">
      <div className="mb-6 flex flex-col items-center text-center">
        <BrandMark className="mb-3 size-11" />
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">
          {isRegister ? "Create your Ripple account" : "Welcome back"}
        </h1>
        <p className="text-muted-foreground mt-1.5 text-sm">
          {isRegister
            ? "Join a calm stream for engineers, designers, and makers."
            : "Sign in to post notes, bookmark stories, and join threads."}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {serverError && (
          <div
            role="alert"
            className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-sm"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        {isRegister && (
          <div className="space-y-1.5">
            <Label htmlFor="auth-name" className="text-sm font-medium">
              Full name
            </Label>
            <Input
              id="auth-name"
              autoComplete="name"
              placeholder="Aarav Sharma"
              className="bg-background/70 h-11 rounded-xl text-[15px]"
              {...form.register("name")}
            />
            {form.formState.errors.name && (
              <p className="text-destructive text-xs">
                {form.formState.errors.name.message}
              </p>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="auth-email" className="text-sm font-medium">
            Email
          </Label>
          <Input
            id="auth-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            className="bg-background/70 h-11 rounded-xl text-[15px]"
            {...form.register("email")}
          />
          {form.formState.errors.email && (
            <p className="text-destructive text-xs">
              {form.formState.errors.email.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="auth-password" className="text-sm font-medium">
            Password
          </Label>
          <div className="relative">
            <Input
              id="auth-password"
              type={showPassword ? "text" : "password"}
              autoComplete={isRegister ? "new-password" : "current-password"}
              placeholder={isRegister ? "At least 6 characters" : "Enter your password"}
              className="bg-background/70 h-11 rounded-xl pr-11 text-[15px]"
              {...form.register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="text-muted-foreground hover:text-foreground absolute top-0 right-0 inline-flex size-11 items-center justify-center rounded-r-xl"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          {form.formState.errors.password && (
            <p className="text-destructive text-xs">
              {form.formState.errors.password.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          disabled={submitting}
          className="h-11 w-full rounded-full bg-[#0071E3] text-[15px] font-medium text-white hover:bg-[#0062c4]"
        >
          {submitting && <Loader2 className="size-4 animate-spin" />}
          {isRegister ? "Create account" : "Sign in"}
        </Button>
      </form>

      <p className="text-muted-foreground mt-6 text-center text-sm">
        {isRegister ? "Already have an account?" : "New to Ripple?"}{" "}
        <Link
          href={isRegister ? "/login" : "/register"}
          className="text-brand font-medium underline-offset-2 hover:underline"
        >
          {isRegister ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </div>
  );
}
