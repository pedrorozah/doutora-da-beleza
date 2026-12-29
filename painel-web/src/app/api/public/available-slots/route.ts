import { NextRequest } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/server';
import { publicJson, publicOptions } from '@/lib/cors';
import { computeAvailableSlots } from '@/lib/slots';
import type { ClinicSettings } from '@/lib/types';

export async function OPTIONS() {
  return publicOptions();
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const date = searchParams.get('date') || '';
  const duration = Number(searchParams.get('duration') || '60');

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(duration) || duration <= 0) {
    return publicJson({ error: 'Parâmetros date (YYYY-MM-DD) e duration válidos são obrigatórios.' }, 400);
  }

  try {
    const supabase = createAdminSupabase();
    const [settingsRes, apptsRes, blocksRes] = await Promise.all([
      supabase.from('settings').select('value').eq('id', 1).single(),
      supabase
        .from('appointments')
        .select('start_at, end_at, status')
        .gte('start_at', `${date}T00:00`)
        .lte('start_at', `${date}T23:59`)
        .neq('status', 'cancelado'),
      supabase
        .from('blocks')
        .select('start_at, end_at')
        .lte('start_at', `${date}T23:59`)
        .gte('end_at', `${date}T00:00`),
    ]);

    if (settingsRes.error || !settingsRes.data) {
      return publicJson({ error: 'Configurações não encontradas.' }, 500);
    }

    const { slots, reserved_slots } = computeAvailableSlots({
      dateISO: date,
      duration,
      settings: settingsRes.data.value as ClinicSettings,
      appointments: apptsRes.data || [],
      blocks: blocksRes.data || [],
    });

    return publicJson({ date, duration, slots, reserved_slots });
  } catch {
    return publicJson({ error: 'Erro ao calcular horários disponíveis.' }, 500);
  }
}
