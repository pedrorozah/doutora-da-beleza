import { NextRequest } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/server';
import { publicJson, publicOptions } from '@/lib/cors';
import { getVerifiedCustomer } from '@/lib/customer-auth';
import { computeAvailableSlots } from '@/lib/slots';
import type { ClinicSettings } from '@/lib/types';

export async function OPTIONS() {
  return publicOptions();
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const date = searchParams.get('date') || '';
  const duration = Number(searchParams.get('duration') || '60');

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(duration) || duration <= 0 || duration>=1440) {
    return publicJson({ error: 'Parâmetros date (YYYY-MM-DD) e duration válidos são obrigatórios.' }, 400);
  }

  try {
    const user=await getVerifiedCustomer(request);
    if (!user) return publicJson({error:'Entre para consultar horários.'},401);
    const supabase = createAdminSupabase();
    const [settingsRes, apptsRes, blocksRes] = await Promise.all([
      supabase.from('settings').select('value').eq('id', 1).single(),
      supabase
        .from('appointments')
        .select('start_at, end_at, status, customer_user_id')
        .gte('end_at', `${date}T00:00`)
        .lte('start_at', `${date}T23:59`)
        .neq('status', 'cancelado'),
      supabase
        .from('blocks')
        .select('start_at, end_at')
        .lte('start_at', `${date}T23:59`)
        .gte('end_at', `${date}T00:00`),
    ]);

    if (settingsRes.error || !settingsRes.data || apptsRes.error || blocksRes.error) {
      return publicJson({ error: 'Configurações não encontradas.' }, 500);
    }

    const { slots, reserved_slots } = computeAvailableSlots({
      dateISO: date,
      duration,
      settings: settingsRes.data.value as ClinicSettings,
      appointments: (apptsRes.data || []).filter(a=>a.customer_user_id!==user.id||a.status!=='agendado'),
      blocks: blocksRes.data || [],
    });

    const now = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date()).replace(' ','T');
    return publicJson({ date, duration, slots:slots.filter(t=>date+'T'+t>now), reserved_slots:reserved_slots.filter(t=>date+'T'+t>now) });
  } catch {
    return publicJson({ error: 'Erro ao calcular horários disponíveis.' }, 500);
  }
}
