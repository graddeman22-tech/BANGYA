'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Compass, ChefHat, User } from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';

export function MobileBottomNav() {
  const pathname = usePathname();
  const { user } = useAuth();

  const items = [
    { href: '/', label: 'Home', icon: Home },
    { href: '/#nearby', label: 'Nearby', icon: Compass },
    { href: '/chefs', label: 'Chefs', icon: ChefHat },
    {
      href: user
        ? user.role === 'ADMIN' || user.role === 'SUPER_ADMIN'
          ? '/admin'
          : user.role === 'PARTNER' || user.role === 'HOME_CHEF'
            ? '/partner'
            : '/dashboard'
        : '/login',
      label: user ? 'Account' : 'Login',
      icon: User,
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md md:hidden"
    >
      <div className="grid h-16 grid-cols-4">
        {items.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                active ? 'text-brand-700' : 'text-ink-soft hover:text-ink'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
