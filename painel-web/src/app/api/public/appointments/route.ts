import { NextRequest } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/server';
import { publicJson, publicOptions } from '@/lib/cors';
import { buildWhatsappLink, formatCents, formatDateBR, normalizePhone } from '@/lib/format';
import { computeAvailableSlots, minutesToTime, timeToMinutes } from '@/lib/slots';
import type { ClinicSettings } from '@/lib/types';

export async function OPTIONS() {
  return publicOptions();
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const name = String(body.name || '').trim();
    const phone = normalizePhone(String(body.phone || ''));
    const birthDate = String(body.birth_date || '').trim();
    const start = String(body.start || '').trim(); // YYYY-MM-DDTHH:MM
    const notes = String(body.notes || '').trim();
    const procedureIds: number[] = Array.isArray(body.procedure_ids)
      ? body.procedure_ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
      : [];

    if (!name || phone.length < 10) {
      return publicJson({ error: 'Informe nome completo e WhatsApp com DDD.' }, 400);
    }
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(start)) {
      return publicJson({ error: 'Data e horário inválidos.' }, 400);
    }
    if (procedureIds.length === 0) {
      return publicJson({ error: 'Selecione ao menos um procedimento.' }, 400);
    }

    const supabase = createAdminSupabase();

    // 1. Carrega procedimentos ativos
    const { data: procs, error: procsErr } = await supabase
      .from('procedures')
      .select('id, name, duration, price, promo_price')
      .in('id', procedureIds)
      .eq('active', true)
      .eq('deleted', false);

    if (procsErr || !procs || procs.length !== procedureIds.length) {
      return publicJson({ error: 'Um ou mais procedimentos não estão disponíveis.' }, 400);
    }

    const totalDuration = procs.reduce((acc, p) => acc + p.duration, 0);
    const totalPrice = procs.reduce(
      (acc, p) => acc + (p.promo_price > 0 ? p.promo_price : p.price),
      0
    );
    const procedureNames = procs.map((p) => p.name).join(' + ');

    const dateISO = start.slice(0, 10);
    const startHHMM = start.slice(11, 16);
    const endHHMM = minutesToTime(timeToMinutes(startHHMM) + totalDuration);
    const endAt = `${dateISO}T${endHHMM}`;

    // 2. Valida disponibilidade no momento da gravação
    const [settingsRes, apptsRes, blocksRes] = await Promise.all([
      supabase.from('settings').select('value').eq('id', 1).single(),
      supabase
        .from('appointments')
        .select('start_at, end_at, status')
        .gte('start_at', `${dateISO}T00:00`)
        .lte('start_at', `${dateISO}T23:59`)
        .neq('status', 'cancelado'),
      supabase
        .from('blocks')
        .select('start_at, end_at')
        .lte('start_at', `${dateISO}T23:59`)
        .gte('end_at', `${dateISO}T00:00`),
    ]);

    if (settingsRes.error || !settingsRes.data) {
      return publicJson({ error: 'Configurações da clínica indisponíveis.' }, 500);
    }
    const settings = settingsRes.data.value as ClinicSettings;

    const { slots } = computeAvailableSlots({
      dateISO,
      duration: totalDuration,
      settings,
      appointments: apptsRes.data || [],
      blocks: blocksRes.data || [],
    });

    if (!slots.includes(startHHMM)) {
      return publicJson(
        { error: 'Este horário acabou de ser reservado. Por favor, escolha outro horário.' },
        409
      );
    }

    // 3. Busca ou cria cliente pelo telefone
    const { data: existingClient } = await supabase
      .from('clients')
      .select('id, birth_date')
      .eq('phone', phone)
      .limit(1)
      .maybeSingle();

    let clientId: number;
    if (existingClient) {
      clientId = existingClient.id;
      if (birthDate && !existingClient.birth_date) {
        await supabase.from('clients').update({ birth_date: birthDate }).eq('id', clientId);
      }
    } else {
      const { data: createdClient, error: clientErr } = await supabase
        .from('clients')
        .insert({ name, phone, birth_date: birthDate, notes: '' })
        .select('id')
        .single();
      if (clientErr || !createdClient) {
        return publicJson({ error: 'Não foi possível cadastrar a cliente.' }, 500);
      }
      clientId = createdClient.id;
    }

    // 4. Registra atendimento
    const { data: createdAppt, error: apptErr } = await supabase
      .from('appointments')
      .insert({
        client_id: clientId,
        procedure_id: procs[0].id,
        procedure_name: procedureNames,
        procedure_ids: procedureIds,
        start_at: start,
        end_at: endAt,
        duration: totalDuration,
        price: totalPrice,
        status: 'agendado',
        received: 0,
        notes,
      })
      .select('id')
      .single();

    if (apptErr || !createdAppt) {
      return publicJson({ error: 'Não foi possível concluir o agendamento.' }, 500);
    }

    const template =
      settings.wpp_templates?.public_confirmation ||
      'Olá! Acabei de realizar um agendamento de {procedimento} para {data} às {horario} ({valor}).';
    const msg = template
      .replaceAll('{cliente}', name)
      .replaceAll('{procedimento}', procedureNames)
      .replaceAll('{data}', formatDateBR(dateISO))
      .replaceAll('{horario}', startHHMM)
      .replaceAll('{valor}', formatCents(totalPrice))
      .replaceAll('{clinica}', settings.profile?.name || 'Doutora da Beleza')
      .replaceAll('{chave_pix}', settings.pix?.key || '');

    const whatsappLink = buildWhatsappLink(settings.profile?.phone || '', msg);

    return publicJson({
      ok: true,
      appointment_id: createdAppt.id,
      whatsapp_link: whatsappLink,
    });
  } catch {
    return publicJson({ error: 'Dados inválidos no agendamento.' }, 400);
  }
}
