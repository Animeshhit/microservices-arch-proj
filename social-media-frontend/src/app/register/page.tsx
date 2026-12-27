import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = {
  title: "Create account",
  description: "Create a new Ripple account.",
};

export default function RegisterPage() {
  return (
    <div className="safe-top safe-bottom relative flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 py-4 sm:px-6">
        <Link
          href="/"
          className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium"
        >
          <ArrowLeft className="size-4" />
          Back
        </Link>
        <ThemeToggle />
      </div>
      <AuthForm mode="register" />
    </div>
  );
}
