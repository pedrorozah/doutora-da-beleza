import type { Appointment, Block, BreakInterval, ClinicSettings } from './types';

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Converte data YYYY-MM-DD para dia da semana no padrão Python (0=Seg .. 6=Dom),
 * preservando compatibilidade com settings.days e settings.day_schedules.
 */
export function getPythonWeekday(dateISO: string): number {
  const [y, m, d] = dateISO.split('-').map(Number);
  const jsDay = new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay(); // 0=Dom..6=Sab
  return (jsDay + 6) % 7; // 0=Seg..6=Dom
}

export function getDayConfig(settings: ClinicSettings, dateISO: string) {
  const weekday = getPythonWeekday(dateISO);
  if (!settings.days.includes(weekday)) {
    return null;
  }

  const custom = settings.day_schedules?.[String(weekday)];
  const useCustom = Boolean(custom?.custom);

  const start = useCustom && custom?.start ? custom.start : settings.start || '09:00';
  const end = useCustom && custom?.end ? custom.end : settings.end || '18:00';

  const breaks: BreakInterval[] = [];
  if (useCustom && Array.isArray(custom?.breaks) && custom.breaks.length > 0) {
    for (const b of custom.breaks) {
      if (b.start && b.end) breaks.push({ start: b.start, end: b.end });
    }
  } else if (useCustom && custom?.break_start && custom?.break_end) {
    breaks.push({ start: custom.break_start, end: custom.break_end });
  } else if (!useCustom && settings.break_start && settings.break_end) {
    breaks.push({ start: settings.break_start, end: settings.break_end });
  }

  return { start, end, breaks };
}

/**
 * Calcula horários disponíveis e reservados para uma data e duração.
 * Regra de negócio preservada do painel-clinica:
 * - Grade de 15 em 15 minutos.
 * - `end` é o último horário de início ofertado (inclusive).
 * - Um atendimento [start, end] mantém os horários até `end` inclusive reservados
 *   (ex: 60 min às 09:00 reserva 09:00..10:00; próximo início é 10:15).
 */
export function computeAvailableSlots(params: {
  dateISO: string;
  duration: number;
  settings: ClinicSettings;
  appointments: Pick<Appointment, 'start_at' | 'end_at' | 'status'>[];
  blocks: Pick<Block, 'start_at' | 'end_at'>[];
}): { slots: string[]; reserved_slots: string[] } {
  const { dateISO, duration, settings, appointments, blocks } = params;
  const config = getDayConfig(settings, dateISO);
  if (!config) {
    return { slots: [], reserved_slots: [] };
  }

  const startMin = timeToMinutes(config.start);
  const endMin = timeToMinutes(config.end);
  const step = 15;

  const activeAppts = appointments
    .filter((a) => a.status !== 'cancelado' && a.start_at.startsWith(dateISO))
    .map((a) => ({
      start: timeToMinutes(a.start_at.slice(11, 16)),
      end: timeToMinutes(a.end_at.slice(11, 16)),
    }));

  const dayBlocks = blocks
    .filter((b) => b.start_at <= `${dateISO}T23:59` && b.end_at >= `${dateISO}T00:00`)
    .map((b) => ({
      start: b.start_at.startsWith(dateISO) ? timeToMinutes(b.start_at.slice(11, 16)) : 0,
      end: b.end_at.startsWith(dateISO) ? timeToMinutes(b.end_at.slice(11, 16)) : 24 * 60,
    }));

  const breakRanges = config.breaks.map((b) => ({
    start: timeToMinutes(b.start),
    end: timeToMinutes(b.end),
  }));

  const slots: string[] = [];
  const reserved_slots: string[] = [];

  for (let t = startMin; t <= endMin; t += step) {
    const slotEnd = t + duration;
    if (slotEnd >= 24 * 60) continue;

    const hitsBreak = breakRanges.some((b) => t < b.end && slotEnd > b.start);
    if (hitsBreak) continue;

    const hitsBlock = dayBlocks.some((b) => t < b.end && slotEnd > b.start);
    if (hitsBlock) continue;

    // Intervalo reservado inclui início e término do atendimento (t <= a.end && slotEnd >= a.start)
    const hitsAppt = activeAppts.some((a) => t <= a.end && slotEnd >= a.start);
    const label = minutesToTime(t);
    if (hitsAppt) {
      reserved_slots.push(label);
    } else {
      slots.push(label);
    }
  }

  return { slots, reserved_slots };
}
