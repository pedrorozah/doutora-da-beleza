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
import { createClient } from '@/lib/supabase/client';
import { Alert, Button, Card, Field, Input, Textarea } from '@/components/ui';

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
  const [confirmed, setConfirmed] = useState<{ whatsappLink: string; replaced: boolean } | null>(null);
  const [existing, setExisting] = useState<{id:number;procedure_name:string;procedure_ids:number[];start_at:string;received:number}|null>(null);
  const [accountReady,setAccountReady]=useState(false);
  const [accountError,setAccountError]=useState('');
  const [refresh,setRefresh]=useState(0);

  useEffect(() => {
    let cancelled=false;
    setAccountReady(false);
    Promise.all([
      fetch('/api/public/info').then((r) => r.json()),
      fetch('/api/public/procedures').then((r) => r.json()),
      fetch('/api/public/appointments',{cache:'no-store'}).then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.error||'Não foi possível consultar sua conta.');return data;}),
    ])
      .then(([infoData, procData, account]) => {
        if(cancelled)return;
        setExisting(account.appointment||null);setName(account.client?.name||'');setPhone(account.client?.phone||'');setBirthDate(account.client?.birth_date||'');setAccountReady(true);setAccountError('');
        if (infoData && !infoData.error) setInfo(infoData);
        if (Array.isArray(procData?.procedures)) {
          setProcedures(procData.procedures);
          const pre = searchParams.get('procs');
          if (pre) {
            const ids = pre
              .split(',')
              .map(Number)
              .filter((n) => procData.procedures.some((p: PublicProcedure) => p.id === n));
            if (ids.length > 0) setSelectedIds([...new Set<number>(ids)]);
          } else if(account.appointment?.procedure_ids) {
            setSelectedIds(account.appointment.procedure_ids.filter((id:number)=>procData.procedures.some((p:PublicProcedure)=>p.id===id)));
          }
        }
      })
      .catch((err) => {
        if(cancelled)return;
        setAccountReady(false);setAccountError(err instanceof Error?err.message:'Não foi possível consultar a conta.');
      });
    return ()=>{cancelled=true};
  }, [searchParams,refresh]);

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

    const controller=new AbortController();
    setLoadingSlots(true);
    setSelectedTime('');
    fetch(`/api/public/available-slots?date=${date}&duration=${totalDuration}`,{signal:controller.signal})
      .then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error);return d;})
      .then((data) => {
        if(controller.signal.aborted)return;
        setSlots(Array.isArray(data.slots) ? data.slots : []);
        setReservedSlots(Array.isArray(data.reserved_slots) ? data.reserved_slots : []);
      })
      .catch(() => {
        if(controller.signal.aborted)return;
        setSlots([]);setReservedSlots([]);setError('Não foi possível consultar os horários.');
      })
      .finally(() => {if(!controller.signal.aborted)setLoadingSlots(false)});
    return ()=>controller.abort();
  }, [date, totalDuration,refresh]);

  function toggleProc(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!accountReady || submitting || selectedIds.length === 0 || !selectedTime) return;
    if(existing&&!window.confirm('Substituir o horário atual? O agendamento antigo só será liberado após a confirmação do novo.'))return;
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
          replace_id: existing?.id ?? null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if(res.status===409){setAccountReady(false);setRefresh(n=>n+1);setSelectedTime('');}
        throw new Error(data.error || 'Não foi possível agendar.');
      }
      setConfirmed({ whatsappLink: data.whatsapp_link || '', replaced: Boolean(data.replaced) });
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
            {confirmed.replaced?'Horário atualizado!':'Horário reservado!'}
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
              setConfirmed(null);setAccountReady(false);setRefresh(n=>n+1);
              setSelectedTime('');
            }}
          >
            Alterar meu horário
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream py-6 px-3 sm:px-5 pb-16">
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Cabeçalho */}
        <header className="text-center space-y-2">
          <img src="/monograma-logo.png" alt="Doutoras da Beleza" className="h-24 w-24 sm:h-28 sm:w-28 object-contain rounded-full mx-auto"/>
          <p className="text-xs uppercase tracking-[0.22em] text-gold font-semibold">
            Agendamento Online
          </p>
          <h1 className="font-serif text-[clamp(1.4rem,5.8vw,2.25rem)] font-bold text-ink leading-tight">
            {info?.clinic_name || 'Doutora da Beleza'}
          </h1>
          {info?.settings?.profile?.tagline && (
            <p className="text-sm text-muted">{info.settings.profile.tagline}</p>
          )}
        </header>

        {info?.settings?.banner?.active && info.settings.banner.message && (
          <Alert tone="gold">{info.settings.banner.message}</Alert>
        )}

        <div className="flex justify-end"><button type="button" className="text-sm font-semibold text-gold underline" onClick={async()=>{await createClient().auth.signOut();location.href='/cliente/login'}}>Sair da conta</button></div>
        {error && <Alert tone="danger">{error}</Alert>}
        {!accountReady&&!accountError&&<p className="text-sm text-center text-muted">Consultando seu agendamento…</p>}
        {accountError&&<Alert tone="danger">{accountError} <button type="button" className="underline font-semibold" onClick={()=>setRefresh(n=>n+1)}>Tentar novamente</button></Alert>}
        {existing&&<Alert tone="gold"><strong>Você já tem um horário reservado.</strong><p className="mt-1">{existing.procedure_name} · {formatDateBR(existing.start_at)} às {existing.start_at.slice(11,16)}.</p><p className="mt-2">Escolha uma nova opção para substituir o horário atual. Sua reserva anterior permanece até confirmar a alteração.</p>{existing.received>0&&<p className="mt-2 font-semibold">Há pagamento registrado. Para alterar, fale com o estúdio.</p>}</Alert>}

        {/* Passo 1: Procedimentos */}
        <Card className="p-3.5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-[clamp(1.05rem,4.7vw,1.45rem)] font-bold text-ink inline-flex items-center gap-2 leading-tight">
              <Sparkles className="w-4 h-4 text-gold shrink-0" />
              1. Escolha os procedimentos
            </h2>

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
            <h2 className="font-serif text-[clamp(1.05rem,4.7vw,1.45rem)] font-bold text-ink inline-flex items-center gap-2 leading-tight">
              <Calendar className="w-4 h-4 text-gold shrink-0" />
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
              <h2 className="font-serif text-[clamp(1.05rem,4.7vw,1.45rem)] font-bold text-ink inline-flex items-center gap-2 leading-tight">
                <Clock className="w-4 h-4 text-gold shrink-0" />
                3. Seus dados
              </h2>

              <p className="text-sm font-medium text-muted">{formatDateBR(date)} às {selectedTime}</p>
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

              <Button type="submit" fullWidth size="lg" disabled={submitting||!accountReady||Boolean(existing&&existing.received>0)}>
                {submitting ? 'Confirmando...' : existing ? 'Substituir agendamento' : 'Confirmar agendamento'}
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
