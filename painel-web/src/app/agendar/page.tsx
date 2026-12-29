'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Calendar,
  Check,
  Clock,
  MessageCircle,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { formatCents, formatDateBR, todayISO } from '@/lib/format';
import { Alert, Badge, Button, Card, Field, Input, Textarea } from '@/components/ui';

interface PublicProcedure {
  id: number;
  name: string;
  description: string;
  duration: number;
  price: number;
  promo_price: number;
  is_featured: number;
  photo_url: string;
}

interface PublicInfo {
  clinic_name: string;
  formatted_phone: string;
  settings: {
    banner?: { active: boolean; message: string; type: string };
    profile?: { tagline?: string; address?: string };
  };
}

function AgendarContent() {
  const searchParams = useSearchParams();
  const [info, setInfo] = useState<PublicInfo | null>(null);
  const [procedures, setProcedures] = useState<PublicProcedure[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [date, setDate] = useState(todayISO);
  const [slots, setSlots] = useState<string[]>([]);
  const [reservedSlots, setReservedSlots] = useState<string[]>([]);
  const [selectedTime, setSelectedTime] = useState('');
  const [loadingSlots, setLoadingSlots] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<{ whatsappLink: string } | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/public/info').then((r) => r.json()),
      fetch('/api/public/procedures').then((r) => r.json()),
    ])
      .then(([infoData, procData]) => {
        if (infoData && !infoData.error) setInfo(infoData);
        if (Array.isArray(procData?.procedures)) {
          setProcedures(procData.procedures);
          const pre = searchParams.get('procs');
          if (pre) {
            const ids = pre
              .split(',')
              .map(Number)
              .filter((n) => procData.procedures.some((p: PublicProcedure) => p.id === n));
            if (ids.length > 0) setSelectedIds(ids);
          }
        }
      })
      .catch(() => {
        setError('Não foi possível carregar os dados da clínica.');
      });
  }, [searchParams]);

  const selectedProcs = procedures.filter((p) => selectedIds.includes(p.id));
  const totalDuration = selectedProcs.reduce((acc, p) => acc + p.duration, 0);
  const totalPrice = selectedProcs.reduce(
    (acc, p) => acc + (p.promo_price > 0 ? p.promo_price : p.price),
    0
  );

  useEffect(() => {
    if (!date || totalDuration <= 0) {
      setSlots([]);
      setReservedSlots([]);
      setSelectedTime('');
      return;
    }

    setLoadingSlots(true);
    setSelectedTime('');
    fetch(`/api/public/available-slots?date=${date}&duration=${totalDuration}`)
      .then((r) => r.json())
      .then((data) => {
        setSlots(Array.isArray(data.slots) ? data.slots : []);
        setReservedSlots(Array.isArray(data.reserved_slots) ? data.reserved_slots : []);
      })
      .catch(() => {
        setSlots([]);
        setReservedSlots([]);
      })
      .finally(() => setLoadingSlots(false));
  }, [date, totalDuration]);

  function toggleProc(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedIds.length === 0 || !selectedTime) return;
    setError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/public/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          phone,
          birth_date: birthDate,
          procedure_ids: selectedIds,
          start: `${date}T${selectedTime}`,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível agendar.');
      }
      setConfirmed({ whatsappLink: data.whatsapp_link || '' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao concluir agendamento.');
    } finally {
      setSubmitting(false);
    }
  }

  const allTimeButtons = Array.from(new Set([...slots, ...reservedSlots])).sort();

  if (confirmed) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-cream">
        <Card className="w-full max-w-md p-6 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-success-bg text-success mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="font-serif text-2xl font-semibold text-ink">
            Horário reservado!
          </h1>
          <p className="text-sm text-ink-soft">
            Seu atendimento para{' '}
            <strong>{selectedProcs.map((p) => p.name).join(' + ')}</strong> foi agendado para{' '}
            <strong>
              {formatDateBR(date)} às {selectedTime}
            </strong>
            .
          </p>
          {confirmed.whatsappLink && (
            <a
              href={confirmed.whatsappLink}
              target="_blank"
              rel="noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-success text-white font-medium hover:opacity-95 transition-opacity"
            >
              <MessageCircle className="w-5 h-5" />
              Confirmar no WhatsApp
            </a>
          )}
          <Button
            variant="secondary"
            fullWidth
            onClick={() => {
              setConfirmed(null);
              setSelectedTime('');
              setSelectedIds([]);
            }}
          >
            Fazer novo agendamento
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream py-6 px-4 pb-16">
      <div className="max-w-xl mx-auto space-y-5">
        {/* Cabeçalho */}
        <header className="text-center space-y-1">
          <p className="text-xs uppercase tracking-[0.22em] text-gold font-semibold">
            Agendamento Online
          </p>
          <h1 className="font-serif text-3xl font-semibold text-ink">
            {info?.clinic_name || 'Doutora da Beleza'}
          </h1>
          {info?.settings?.profile?.tagline && (
            <p className="text-sm text-muted">{info.settings.profile.tagline}</p>
          )}
        </header>

        {info?.settings?.banner?.active && info.settings.banner.message && (
          <Alert tone="gold">{info.settings.banner.message}</Alert>
        )}

        {error && <Alert tone="danger">{error}</Alert>}

        {/* Passo 1: Procedimentos */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-semibold text-ink inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-gold" />
              1. Escolha os procedimentos
            </h2>
            {selectedProcs.length > 0 && (
              <Badge tone="gold">
                {selectedProcs.length} · {formatCents(totalPrice)}
              </Badge>
            )}
          </div>

          {procedures.length === 0 ? (
            <p className="text-sm text-muted">
              Nenhum procedimento ativo disponível no momento.
            </p>
          ) : (
            <div className="space-y-2.5">
              {procedures.map((p) => {
                const checked = selectedIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleProc(p.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-center gap-3 ${
                      checked
                        ? 'border-gold bg-gold-light/50 ring-2 ring-gold/20'
                        : 'border-line bg-white hover:bg-subtle'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                        checked
                          ? 'bg-gold border-gold text-white'
                          : 'border-line-strong bg-white'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5" />}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm text-ink">{p.name}</p>
                      <p className="text-xs text-muted">{p.duration} min</p>
                    </div>

                    <div className="text-right shrink-0">
                      {p.promo_price > 0 ? (
                        <>
                          <p className="text-[11px] text-muted line-through">
                            {formatCents(p.price)}
                          </p>
                          <p className="text-sm font-semibold text-gold">
                            {formatCents(p.promo_price)}
                          </p>
                        </>
                      ) : (
                        <p className="text-sm font-semibold text-ink">{formatCents(p.price)}</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        {/* Passo 2: Data e Horário */}
        {selectedProcs.length > 0 && (
          <Card className="p-5 space-y-4">
            <h2 className="font-serif text-lg font-semibold text-ink inline-flex items-center gap-2">
              <Calendar className="w-4 h-4 text-gold" />
              2. Escolha data e horário
            </h2>

            <Field label="Data desejada">
              <Input
                type="date"
                min={todayISO()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>

            <div className="space-y-2">
              <span className="block text-xs font-semibold uppercase tracking-wide text-muted">
                Horários ({totalDuration} min)
              </span>

              {loadingSlots ? (
                <p className="text-sm text-muted">Buscando horários...</p>
              ) : allTimeButtons.length === 0 ? (
                <p className="text-sm text-muted">
                  Sem horários disponíveis nesta data. Tente outro dia.
                </p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {allTimeButtons.map((t) => {
                    const isReserved = reservedSlots.includes(t) && !slots.includes(t);
                    const isSelected = selectedTime === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        disabled={isReserved}
                        onClick={() => setSelectedTime(t)}
                        className={`py-2.5 px-2 rounded-xl text-sm font-medium border transition-colors ${
                          isReserved
                            ? 'bg-subtle text-muted/60 border-line line-through cursor-not-allowed'
                            : isSelected
                            ? 'bg-gold text-white border-gold shadow-gold'
                            : 'bg-white text-ink border-line-strong hover:border-gold'
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>
        )}

        {/* Passo 3: Seus Dados */}
        {selectedTime && (
          <Card className="p-5">
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="font-serif text-lg font-semibold text-ink inline-flex items-center gap-2">
                <Clock className="w-4 h-4 text-gold" />
                3. Seus dados · {formatDateBR(date)} às {selectedTime}
              </h2>

              <Field label="Seu nome completo">
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Maria Silva"
                />
              </Field>

              <Field label="WhatsApp com DDD">
                <Input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(11) 99999-9999"
                />
              </Field>

              <Field label="Data de nascimento (opcional)">
                <Input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                />
              </Field>

              <Field label="Observações (opcional)">
                <Textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Alguma preferência ou observação?"
                />
              </Field>

              <div className="p-3.5 rounded-xl bg-subtle border border-line flex items-center justify-between text-sm">
                <span className="text-ink-soft">Total estimado</span>
                <strong className="text-ink text-base">{formatCents(totalPrice)}</strong>
              </div>

              <Button type="submit" fullWidth size="lg" disabled={submitting}>
                {submitting ? 'Confirmando...' : 'Confirmar agendamento'}
              </Button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}

export default function AgendarPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-cream text-sm text-muted">
          Carregando agendamento...
        </div>
      }
    >
      <AgendarContent />
    </Suspense>
  );
}
