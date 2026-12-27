"use client";

import { Bell, Compass, Home, LogOut, Menu, Settings, User } from "lucide-react";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/actions";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { SessionUser } from "@/lib/types";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { href: "/feed", label: "Feed", icon: Home },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/notifications", label: "Activity", icon: Bell },
  { href: "/profile/arjun_m", label: "Profile", icon: User },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function SiteHeader({ user }: { user: SessionUser | null }) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);

  return (
    <header className="glass-chrome safe-top sticky top-0 z-40 border-b">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="text-foreground flex min-h-11 items-center gap-2.5 rounded-xl pr-2 font-semibold tracking-tight"
          >
            <BrandMark className="size-8" />
            <span className="text-[17px]">Ripple</span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="ml-2 hidden items-center gap-1 md:flex"
          >
            {NAV_LINKS.map((item) => {
              const active =
                pathname === item.href ||
                (item.href === "/profile/arjun_m" && pathname.startsWith("/profile/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-brand-soft text-brand"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-1.5">
          <ThemeToggle />

          {user ? (
            <div className="hidden items-center gap-2 sm:flex">
              <span className="text-muted-foreground max-w-36 truncate text-sm font-medium">
                {user.name}
              </span>
              <form action={logoutAction}>
                <Button
                  type="submit"
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground hover:text-foreground h-9 rounded-full px-3"
                >
                  <LogOut className="size-4" />
                  Sign out
                </Button>
              </form>
            </div>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Button
                variant="ghost"
                size="sm"
                nativeButton={false}
                render={<Link href="/login" />}
                className="h-9 rounded-full px-3.5 text-sm"
              >
                Sign in
              </Button>
              <Button
                size="sm"
                nativeButton={false}
                render={<Link href="/register" />}
                className="h-9 rounded-full bg-[#0071E3] px-4 text-sm text-white hover:bg-[#0062c4]"
              >
                Join Ripple
              </Button>
            </div>
          )}

          {/* Mobile Drawer Trigger */}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Open navigation menu"
                  className="size-11 rounded-full md:hidden"
                />
              }
            >
              <Menu className="size-5" />
            </SheetTrigger>
            <SheetContent side="right" className="glass-chrome w-72 border-l p-0">
              <SheetHeader className="px-5 py-4 text-left">
                <SheetTitle className="flex items-center gap-2.5 text-base font-semibold">
                  <BrandMark className="size-7" />
                  Ripple
                </SheetTitle>
              </SheetHeader>
              <Separator />
              <nav className="space-y-1 p-3" aria-label="Mobile navigation">
                {NAV_LINKS.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={cn(
                        "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors",
                        active
                          ? "bg-brand-soft text-brand"
                          : "text-foreground hover:bg-secondary"
                      )}
                    >
                      <Icon className="size-5" />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
              <Separator />
              <div className="space-y-2 p-4">
                {user ? (
                  <>
                    <div className="px-1 pb-1">
                      <p className="truncate text-sm font-semibold">{user.name}</p>
                      <p className="text-muted-foreground truncate text-xs">
                        {user.email}
                      </p>
                    </div>
                    <form action={logoutAction}>
                      <Button
                        type="submit"
                        variant="outline"
                        className="h-11 w-full rounded-xl"
                      >
                        <LogOut className="size-4" />
                        Sign out
                      </Button>
                    </form>
                  </>
                ) : (
                  <div className="grid gap-2">
                    <Button
                      nativeButton={false}
                      render={<Link href="/register" onClick={() => setOpen(false)} />}
                      className="h-11 w-full rounded-xl bg-[#0071E3] text-white hover:bg-[#0062c4]"
                    >
                      Create account
                    </Button>
                    <Button
                      variant="outline"
                      nativeButton={false}
                      render={<Link href="/login" onClick={() => setOpen(false)} />}
                      className="h-11 w-full rounded-xl"
                    >
                      Sign in
                    </Button>
                  </div>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
