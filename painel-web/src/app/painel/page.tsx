'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  Plus,
  CheckCircle2,
  XCircle,
  MessageCircle,
  Ban,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Copy,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  buildWhatsappLink,
  formatCents,
  formatDateBR,
  formatPhone,
  normalizePhone,
  todayISO,
} from '@/lib/format';
import { minutesToTime, timeToMinutes } from '@/lib/slots';
import type { Appointment, Block, Procedure } from '@/lib/types';
import { Alert, Badge, Button, Card, Field, Input, Modal, Select, Textarea } from '@/components/ui';

interface AppointmentRow extends Appointment {
  clients?: { name: string; phone: string } | null;
}

function addDays(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

export default function AgendaPage() {
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [procedures, setProcedures] = useState<Procedure[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null
  );

  // Modal Novo Agendamento
  const [openNewAppt, setOpenNewAppt] = useState(false);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [selectedProcId, setSelectedProcId] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Modal Novo Bloqueio
  const [openBlock, setOpenBlock] = useState(false);
  const [blockStart, setBlockStart] = useState('12:00');
  const [blockEnd, setBlockEnd] = useState('13:00');
  const [blockReason, setBlockReason] = useState('');

  const loadDay = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const [apptsRes, blocksRes, procsRes] = await Promise.all([
        supabase
          .from('appointments')
          .select('*, clients(name, phone)')
          .gte('start_at', `${selectedDate}T00:00`)
          .lte('start_at', `${selectedDate}T23:59`)
          .order('start_at', { ascending: true }),
        supabase
          .from('blocks')
          .select('*')
          .lte('start_at', `${selectedDate}T23:59`)
          .gte('end_at', `${selectedDate}T00:00`)
          .order('start_at', { ascending: true }),
        supabase
          .from('procedures')
          .select('*')
          .eq('active', true)
          .eq('deleted', false)
          .order('name', { ascending: true }),
      ]);

      setAppointments((apptsRes.data || []) as AppointmentRow[]);
      setBlocks((blocksRes.data || []) as Block[]);
      setProcedures((procsRes.data || []) as Procedure[]);
    } catch {
      setFeedback({ tone: 'danger', text: 'Não foi possível carregar a agenda.' });
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadDay();
  }, [loadDay]);

  async function handleCreateAppointment(e: React.FormEvent) {
    e.preventDefault();
    const proc = procedures.find((p) => String(p.id) === selectedProcId);
    const phone = normalizePhone(clientPhone);
    if (!proc || !clientName.trim() || phone.length < 10) {
      setFeedback({
        tone: 'danger',
        text: 'Preencha nome da cliente, WhatsApp com DDD e procedimento.',
      });
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { data: existing } = await supabase
        .from('clients')
        .select('id')
        .eq('phone', phone)
        .limit(1)
        .maybeSingle();

      let clientId = existing?.id;
      if (!clientId) {
        const { data: created, error: cErr } = await supabase
          .from('clients')
          .insert({ name: clientName.trim(), phone, notes: '', birth_date: '' })
          .select('id')
          .single();
        if (cErr || !created) throw cErr;
        clientId = created.id;
      }

      const startAt = `${selectedDate}T${startTime}`;
      const endAt = `${selectedDate}T${minutesToTime(timeToMinutes(startTime) + proc.duration)}`;
      const price = proc.promo_price > 0 ? proc.promo_price : proc.price;

      const { error: aErr } = await supabase.from('appointments').insert({
        client_id: clientId,
        procedure_id: proc.id,
        procedure_name: proc.name,
        procedure_ids: [proc.id],
        start_at: startAt,
        end_at: endAt,
        duration: proc.duration,
        price,
        status: 'agendado',
        received: 0,
        notes: notes.trim(),
      });
      if (aErr) throw aErr;

      setOpenNewAppt(false);
      setClientName('');
      setClientPhone('');
      setNotes('');
      setFeedback({ tone: 'success', text: 'Atendimento agendado com sucesso.' });
      loadDay();
    } catch {
      setFeedback({ tone: 'danger', text: 'Não foi possível salvar o agendamento.' });
    } finally {
      setSaving(false);
    }
  }

  function reviewLink(token:string){
    const base=process.env.NEXT_PUBLIC_SITE_URL||(typeof window!=='undefined'&&['localhost','127.0.0.1'].includes(window.location.hostname)?'http://localhost:4321':'https://doutora-da-beleza.vercel.app');
    const url=new URL('/avaliar',base);url.searchParams.set('token',token);return url.href;
  }
  async function copyReview(token:string){
    try{await navigator.clipboard.writeText(reviewLink(token));setFeedback({tone:'success',text:'Link individual de avaliação copiado.'})}
    catch{setFeedback({tone:'danger',text:'Não foi possível copiar. Utilize o botão de WhatsApp.'})}
  }
  async function updateStatus(appt: AppointmentRow, status: 'concluido' | 'cancelado') {
    const supabase = createClient();
    const updates =
      status === 'concluido'
        ? { status, received: appt.price }
        : { status };

    const { data: updated, error } = await supabase.from('appointments').update(updates).eq('id', appt.id).eq('status','agendado').select('review_token').single();
    if (error) {
      setFeedback({ tone: 'danger', text: 'Erro ao atualizar status.' });
      return;
    }

    if (status === 'concluido' && appt.price > appt.received) {
      await supabase.from('payments').insert({
        appointment_id: appt.id,
        client_id: appt.client_id,
        amount: appt.price - appt.received,
        fee_amount: 0,
        method: 'outro',
        installments: 1,
        paid_at: appt.start_at,
        notes: `Conclusão · ${appt.procedure_name}`,
      });
    }

    setFeedback({
      tone: 'success',
      text: status === 'concluido' ? (updated?.review_token?'Atendimento concluído. Link de avaliação gerado.':'Atendimento concluído. Não foi possível obter o link.') : 'Atendimento cancelado.',
    });
    loadDay();
  }

  async function handleCreateBlock(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from('blocks').insert({
        start_at: `${selectedDate}T${blockStart}`,
        end_at: `${selectedDate}T${blockEnd}`,
        reason: blockReason.trim() || 'Bloqueio manual',
      });
      if (error) throw error;
      setOpenBlock(false);
      setBlockReason('');
      setFeedback({ tone: 'success', text: 'Bloqueio adicionado.' });
      loadDay();
    } catch {
      setFeedback({ tone: 'danger', text: 'Erro ao criar bloqueio.' });
    } finally {
      setSaving(false);
    }
  }

  async function deleteBlock(id: number) {
    const supabase = createClient();
    await supabase.from('blocks').delete().eq('id', id);
    loadDay();
  }

  const activeCount = appointments.filter((a) => a.status !== 'cancelado').length;
  const totalDay = appointments
    .filter((a) => a.status !== 'cancelado')
    .reduce((acc, a) => acc + a.price, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-ink">Agenda</h2>
          <p className="text-sm text-muted">
            {activeCount} atendimento(s) · Previsto: {formatCents(totalDay)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setOpenBlock(true)}>
            <Ban className="w-4 h-4" />
            Bloquear horário
          </Button>
          <Button size="sm" onClick={() => setOpenNewAppt(true)}>
            <Plus className="w-4 h-4" />
            Novo agendamento
          </Button>
        </div>
      </div>

      {/* Navegação de Data */}
      <Card className="p-3 flex items-center justify-between gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setSelectedDate((d) => addDays(d, -1))}
          aria-label="Dia anterior"
        >
          <ChevronLeft className="w-4 h-4" />
        </Button>

        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-gold hidden sm:block" />
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-lg border border-line-strong bg-white px-3 py-1.5 text-sm font-medium text-ink focus:border-gold focus:outline-none"
          />
          {selectedDate !== todayISO() && (
            <Button variant="ghost" size="sm" onClick={() => setSelectedDate(todayISO())}>
              Hoje
            </Button>
          )}
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setSelectedDate((d) => addDays(d, 1))}
          aria-label="Próximo dia"
        >
          <ChevronRight className="w-4 h-4" />
        </Button>
      </Card>

      {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

      {/* Bloqueios do dia */}
      {blocks.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
            Bloqueios em {formatDateBR(selectedDate)}
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {blocks.map((b) => (
              <Card key={b.id} className="p-3.5 flex items-center justify-between gap-3 bg-subtle">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink truncate">{b.reason}</p>
                  <p className="text-xs text-muted">
                    {b.start_at.slice(11, 16)} – {b.end_at.slice(11, 16)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteBlock(b.id)}
                  className="p-1.5 rounded-lg text-danger hover:bg-danger-bg"
                  aria-label="Remover bloqueio"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Lista de Atendimentos */}
      {loading ? (
        <Card className="p-8 text-center text-sm text-muted">Carregando agenda...</Card>
      ) : appointments.length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <p className="font-serif text-lg text-ink">Nenhum atendimento em {formatDateBR(selectedDate)}</p>
          <p className="text-sm text-muted">
            Toque em &ldquo;Novo agendamento&rdquo; ou compartilhe o link <code>/agendar</code>.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {appointments.map((a) => {
            const client = a.clients;
            const tone =
              a.status === 'concluido'
                ? 'success'
                : a.status === 'cancelado'
                ? 'danger'
                : 'gold';
            const wppLink = client?.phone
              ? buildWhatsappLink(
                  client.phone,
                  a.status==='concluido'&&a.review_token
                    ? `Olá ${client.name}! Obrigada pelo atendimento de ${a.procedure_name}. Avalie sua experiência: ${reviewLink(a.review_token)}`
                    : `Olá ${client.name}! Confirmando seu atendimento de ${a.procedure_name} em ${formatDateBR(
                    a.start_at.slice(0, 10)
                  )} às ${a.start_at.slice(11, 16)}.`
                )
              : '';

            return (
              <Card key={a.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-sm font-semibold text-ink">
                        <Clock className="w-3.5 h-3.5 text-gold" />
                        {a.start_at.slice(11, 16)} – {a.end_at.slice(11, 16)}
                      </span>
                      <Badge tone={tone}>{a.status}</Badge>
                    </div>
                    <p className="font-medium text-ink truncate">
                      {client?.name || 'Cliente'}
                    </p>
                    <p className="text-sm text-ink-soft">{a.procedure_name}</p>
                    {client?.phone && (
                      <p className="text-xs text-muted">{formatPhone(client.phone)}</p>
                    )}
                    {a.notes && <p className="text-xs text-muted italic">{a.notes}</p>}
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold text-ink">{formatCents(a.price)}</p>
                    <p className="text-xs text-muted">{a.duration} min</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line">
                  {a.status === 'agendado' && (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => updateStatus(a, 'concluido')}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                        Concluir
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => updateStatus(a, 'cancelado')}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Cancelar
                      </Button>
                    </>
                  )}
                  {a.status==='concluido'&&a.review_token&&<Button size="sm" variant="secondary" onClick={()=>copyReview(a.review_token!)}><Copy className="w-3.5 h-3.5"/>Copiar link de avaliação</Button>}
                  {wppLink && (
                    <a
                      href={wppLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-success-bg text-success border border-success/20 hover:bg-success hover:text-white transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      {a.status==='concluido'&&a.review_token?'Enviar avaliação':'WhatsApp'}
                    </a>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal Novo Agendamento */}
      <Modal
        open={openNewAppt}
        title={`Novo agendamento · ${formatDateBR(selectedDate)}`}
        onClose={() => setOpenNewAppt(false)}
      >
        <form onSubmit={handleCreateAppointment} className="space-y-4">
          <Field label="Nome da cliente">
            <Input
              required
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Nome completo"
            />
          </Field>
          <Field label="WhatsApp com DDD">
            <Input
              required
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder="(11) 99999-9999"
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Procedimento">
              <Select
                required
                value={selectedProcId}
                onChange={(e) => setSelectedProcId(e.target.value)}
              >
                <option value="">Selecione...</option>
                {procedures.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.duration}min · {formatCents(p.promo_price || p.price)})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Horário">
              <Input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Observações (opcional)">
            <Textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalhes do atendimento..."
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpenNewAppt(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar agendamento'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Novo Bloqueio */}
      <Modal
        open={openBlock}
        title={`Bloquear horário · ${formatDateBR(selectedDate)}`}
        onClose={() => setOpenBlock(false)}
      >
        <form onSubmit={handleCreateBlock} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Início">
              <Input
                type="time"
                required
                value={blockStart}
                onChange={(e) => setBlockStart(e.target.value)}
              />
            </Field>
            <Field label="Fim">
              <Input
                type="time"
                required
                value={blockEnd}
                onChange={(e) => setBlockEnd(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Motivo">
            <Input
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="Ex.: Almoço, curso, compromisso..."
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpenBlock(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar bloqueio'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
