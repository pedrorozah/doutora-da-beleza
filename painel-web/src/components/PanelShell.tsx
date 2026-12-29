'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Calendar,
  Sparkles,
  Settings,
  LogOut,
  Copy,
  Check,
  ExternalLink,
  Shield,
  Star,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { Profile } from '@/lib/types';
import { Badge } from './ui';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  visible: boolean;
}

export function PanelShell({
  profile,
  clinicName,
  children,
}: {
  profile: Profile;
  clinicName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [copied, setCopied] = useState(false);

  const isOwner = profile.role === 'owner';
  const navItems: NavItem[] = [
    {
      href: '/painel',
      label: 'Agenda',
      icon: Calendar,
      visible: isOwner || Boolean(profile.permissions?.agenda),
    },
    {
      href: '/painel/procedimentos',
      label: 'Procedimentos',
      icon: Sparkles,
      visible: isOwner || Boolean(profile.permissions?.procedures),
    },
    {href:'/painel/avaliacoes',label:'Avaliações',icon:Star,visible:isOwner||Boolean(profile.permissions?.testimonials)},
    {
      href: '/painel/configuracoes',
      label: 'Configurações',
      icon: Settings,
      visible: isOwner || Boolean(profile.permissions?.settings),
    },
  ].filter((item) => item.visible);

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace('/login');
    router.refresh();
  }

  async function copyBookingLink() {
    const url = `${window.location.origin}/agendar`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.open(url, '_blank');
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-cream">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-sidebar border-r border-line p-5 justify-between sticky top-0 h-screen">
        <div className="space-y-6">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-muted font-semibold">
              Painel Clínico
            </p>
            <h1 className="font-serif text-2xl font-semibold text-ink mt-1">
              {clinicName}
            </h1>
            <div className="mt-2 flex items-center gap-2">
              <Badge tone={isOwner ? 'gold' : 'neutral'}>
                <Shield className="w-3 h-3" />
                {isOwner ? 'Dona · Acesso Total' : 'Equipe'}
              </Badge>
            </div>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/painel'
                  ? pathname === '/painel'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? 'bg-white text-ink shadow-card border border-line'
                      : 'text-ink-soft hover:bg-white/60'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 ${active ? 'text-gold' : 'text-muted'}`}
                  />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-4 border-t border-line">
          <button
            type="button"
            onClick={copyBookingLink}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white border border-line-strong text-xs font-medium text-ink hover:bg-subtle transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-success" />
                Link copiado!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-gold" />
                Copiar link /agendar
              </>
            )}
          </button>

          <Link
            href="/agendar"
            target="_blank"
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-ink-soft hover:bg-white/60 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Abrir autoagendamento
          </Link>

          <div className="pt-2 flex items-center justify-between text-xs text-muted">
            <span className="truncate max-w-[140px]" title={profile.email}>
              {profile.full_name || profile.email}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 text-danger hover:underline font-medium"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair
            </button>
          </div>
        </div>
      </aside>

      {/* Topbar Mobile */}
      <header className="lg:hidden sticky top-0 z-30 bg-sidebar/95 backdrop-blur border-b border-line px-4 py-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="font-serif text-lg font-semibold text-ink truncate">
            {clinicName}
          </h1>
          <p className="text-[11px] text-muted truncate">
            {isOwner ? 'Dona · Acesso Total' : 'Equipe'} · {profile.full_name || profile.email}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={copyBookingLink}
            aria-label="Copiar link de agendamento"
            className="p-2 rounded-xl bg-white border border-line text-ink"
          >
            {copied ? (
              <Check className="w-4 h-4 text-success" />
            ) : (
              <Copy className="w-4 h-4 text-gold" />
            )}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sair"
            className="p-2 rounded-xl bg-white border border-line text-danger"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-10">
        {children}
      </main>

      {/* Navegação Inferior Mobile */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-line px-2 py-1.5 flex items-center justify-around">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === '/painel'
              ? pathname === '/painel'
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-1 sm:px-3 py-1.5 rounded-xl text-[10px] sm:text-[11px] font-medium transition-colors ${
                active ? 'text-gold bg-gold-light/60' : 'text-muted'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <Link
          href="/agendar"
          className="flex flex-col items-center gap-0.5 px-1 sm:px-3 py-1.5 rounded-xl text-[10px] sm:text-[11px] font-medium text-muted"
        >
          <ExternalLink className="w-5 h-5" />
          <span>Agendar</span>
        </Link>
      </nav>
    </div>
  );
}
