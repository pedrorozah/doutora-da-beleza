import React from 'react';
import { redirect } from 'next/navigation';
import { getCurrentMember } from '@/lib/auth';
import { createServerSupabase } from '@/lib/supabase/server';
import { PanelShell } from '@/components/PanelShell';
import type { ClinicSettings } from '@/lib/types';

export default async function PainelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getCurrentMember();
  if (!profile) {
    const supabase = await createServerSupabase();
    const {data:{user}} = await supabase.auth.getUser();
    redirect(user ? '/cliente/login' : '/login');
  }

  const supabase = await createServerSupabase();
  const { data } = await supabase
    .from('settings')
    .select('value')
    .eq('id', 1)
    .maybeSingle();

  const settings = data?.value as ClinicSettings | undefined;
  const clinicName = settings?.profile?.name || 'Doutora da Beleza';

  return (
    <PanelShell profile={profile} clinicName={clinicName}>
      {children}
    </PanelShell>
  );
}
