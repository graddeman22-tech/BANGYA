'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'motion/react';
import { Menu, X, LogOut, LayoutDashboard, ChefHat, Compass } from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/components/providers/AuthProvider';

const navLinks = [
  { href: '/#nearby', label: 'Kitchens' },
  { href: '/chefs', label: 'Chefs' },
  { href: '/explore-3d', label: '3D Tour' },
  { href: '/ai', label: 'BANGYA AI' },
  { href: '/#plans', label: 'Plans' },
  { href: '/our-story', label: 'Our Story' },
  { href: '/contact', label: 'Contact' },
];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { user, logout } = useAuth();
  const pathname = usePathname();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const workspaceHref =
    user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN'
      ? '/admin'
      : user?.role === 'PARTNER' || user?.role === 'HOME_CHEF'
        ? '/partner'
        : '/dashboard';
  const workspaceLabel =
    user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN'
      ? 'Admin Console'
      : user?.role === 'PARTNER' || user?.role === 'HOME_CHEF'
        ? 'Partner Studio'
        : 'My Meals';

  return (
    <header
      className={`sticky top-0 z-40 border-b transition-all duration-300 backdrop-blur-md ${
        scrolled
          ? 'border-line bg-canvas/95 shadow-warm'
          : 'border-line/70 bg-canvas/85'
      }`}
    >
      <div className="bangya-container flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 focus:outline-none">
          <BrandMark size={34} />
          <div className="leading-none">
            <span className="font-display text-lg font-bold tracking-tight text-brand-700">BANGYA</span>
            <span className="hidden text-[10px] font-medium tracking-wide text-ink-soft sm:block">
              Ghar Jaisa Khana
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 xl:gap-2 lg:flex" aria-label="Main navigation">
          {navLinks.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition-colors hover:text-brand-700 ${
                  active ? 'text-brand-700' : 'text-ink-muted'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="bangya-nav-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-full bg-brand-50 ring-1 ring-brand-200/70"
                  />
                )}
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          {user ? (
            <>
              <Link
                href={workspaceHref}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl bg-sand px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-brand-50 hover:text-brand-700"
              >
                {user.role === 'ADMIN' || user.role === 'SUPER_ADMIN' ? (
                  <LayoutDashboard className="h-4 w-4" />
                ) : user.role === 'PARTNER' || user.role === 'HOME_CHEF' ? (
                  <ChefHat className="h-4 w-4" />
                ) : (
                  <Compass className="h-4 w-4" />
                )}
                {workspaceLabel}
              </Link>
              <Button variant="ghost" size="sm" onClick={() => void logout()} leftIcon={<LogOut className="h-4 w-4" />}>
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex h-9 items-center whitespace-nowrap px-3.5 text-sm font-semibold text-ink-muted transition-colors hover:text-ink"
              >
                Log in
              </Link>
              <Link
                href="/register"
                className="inline-flex h-9 items-center whitespace-nowrap rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-700"
              >
                Join BANGYA
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-ink lg:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-line bg-surface px-4 pb-5 pt-3 lg:hidden">
          <nav className="flex flex-col space-y-1">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-ink hover:bg-sand"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
            {user ? (
              <>
                <Link
                  href={workspaceHref}
                  onClick={() => setOpen(false)}
                  className="flex h-11 items-center justify-center rounded-xl bg-ink text-sm font-semibold text-white"
                >
                  {workspaceLabel}
                </Link>
                <Button variant="outline" onClick={() => { setOpen(false); void logout(); }}>
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="flex h-11 items-center justify-center rounded-xl border border-line text-sm font-semibold text-ink"
                >
                  Log in
                </Link>
                <Link
                  href="/register"
                  onClick={() => setOpen(false)}
                  className="flex h-11 items-center justify-center rounded-xl bg-brand-600 text-sm font-semibold text-white"
                >
                  Join BANGYA
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
