'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Save, Users, Shield } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { ClinicSettings, Profile, UserPermissions } from '@/lib/types';
import { Alert, Badge, Button, Card, Field, Input, Select, Textarea } from '@/components/ui';

const WEEKDAYS = [
  { id: 0, label: 'Seg' },
  { id: 1, label: 'Ter' },
  { id: 2, label: 'Qua' },
  { id: 3, label: 'Qui' },
  { id: 4, label: 'Sex' },
  { id: 5, label: 'Sáb' },
  { id: 6, label: 'Dom' },
];

const PERMISSION_LABELS: { key: keyof UserPermissions; label: string }[] = [
  { key: 'agenda', label: 'Agenda' },
  { key: 'clients', label: 'Clientes' },
  { key: 'procedures', label: 'Procedimentos' },
  { key: 'finance', label: 'Financeiro' },
  { key: 'packages', label: 'Pacotes' },
  { key: 'crm', label: 'CRM' },
  { key: 'testimonials', label: 'Depoimentos' },
  { key: 'settings', label: 'Configurações' },
];

export default function ConfiguracoesPage() {
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [team, setTeam] = useState<Profile[]>([]);
  const [me, setMe] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const [settingsRes, teamRes] = await Promise.all([
        supabase.from('settings').select('value').eq('id', 1).single(),
        supabase.from('profiles').select('*').in('role',['owner','staff']).order('created_at', { ascending: true }),
      ]);

      if (settingsRes.data?.value) {
        setSettings(settingsRes.data.value as ClinicSettings);
      }
      const members = (teamRes.data || []) as Profile[];
      setTeam(members);
      if (user) {
        setMe(members.find((m) => m.id === user.id) || null);
      }
    } catch {
      setFeedback({ tone: 'danger', text: 'Não foi possível carregar as configurações.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function toggleDay(dayId: number) {
    if (!settings) return;
    const exists = settings.days.includes(dayId);
    const nextDays = exists
      ? settings.days.filter((d) => d !== dayId)
      : [...settings.days, dayId].sort((a, b) => a - b);
    setSettings({ ...settings, days: nextDays });
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setFeedback(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('settings')
        .update({ value: settings, updated_at: new Date().toISOString() })
        .eq('id', 1);
      if (error) throw error;
      setFeedback({ tone: 'success', text: 'Configurações salvas com sucesso.' });
    } catch {
      setFeedback({
        tone: 'danger',
        text: 'Apenas a conta Dona pode alterar as configurações.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function togglePermission(member: Profile, key: keyof UserPermissions) {
    const nextPerms: UserPermissions = {
      ...member.permissions,
      [key]: !member.permissions?.[key],
    };
    const supabase = createClient();
    const { error } = await supabase
      .from('profiles')
      .update({ permissions: nextPerms })
      .eq('id', member.id);
    if (error) {
      setFeedback({ tone: 'danger', text: 'Erro ao atualizar permissão da equipe.' });
      return;
    }
    setTeam((prev) =>
      prev.map((m) => (m.id === member.id ? { ...m, permissions: nextPerms } : m))
    );
  }

  async function toggleMemberActive(member: Profile) {
    const supabase = createClient();
    const { error } = await supabase
      .from('profiles')
      .update({ active: !member.active })
      .eq('id', member.id);
    if (error) return;
    setTeam((prev) =>
      prev.map((m) => (m.id === member.id ? { ...m, active: !member.active } : m))
    );
  }

  if (loading || !settings) {
    return <Card className="p-8 text-center text-sm text-muted">Carregando configurações...</Card>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-ink">
          Configurações
        </h2>
        <p className="text-sm text-muted">
          Perfil da clínica, horários de atendimento, PIX e permissões da equipe
        </p>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

      <form onSubmit={handleSaveSettings} className="space-y-5">
        {/* Perfil */}
        <Card className="p-5 space-y-4">
          <h3 className="font-serif text-lg font-semibold text-ink">Perfil da Clínica</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Nome da clínica">
              <Input
                value={settings.profile.name}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    profile: { ...settings.profile, name: e.target.value },
                  })
                }
              />
            </Field>
            <Field label="WhatsApp oficial (com DDD)">
              <Input
                value={settings.profile.phone}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    profile: { ...settings.profile, phone: e.target.value },
                  })
                }
                placeholder="11999999999"
              />
            </Field>
            <Field label="Instagram (sem @)">
              <Input
                value={settings.profile.instagram}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    profile: { ...settings.profile, instagram: e.target.value },
                  })
                }
                placeholder="doutoradabeleza"
              />
            </Field>
            <Field label="Endereço">
              <Input
                value={settings.profile.address}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    profile: { ...settings.profile, address: e.target.value },
                  })
                }
                placeholder="Rua, número, bairro - Cidade"
              />
            </Field>
          </div>
        </Card>

        {/* Horários */}
        <Card className="p-5 space-y-4">
          <h3 className="font-serif text-lg font-semibold text-ink">Horários de Atendimento</h3>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((day) => {
              const active = settings.days.includes(day.id);
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => toggleDay(day.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-gold text-white border-gold'
                      : 'bg-white text-muted border-line-strong'
                  }`}
                >
                  {day.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label="Início">
              <Input
                type="time"
                value={settings.start}
                onChange={(e) => setSettings({ ...settings, start: e.target.value })}
              />
            </Field>
            <Field label="Último início">
              <Input
                type="time"
                value={settings.end}
                onChange={(e) => setSettings({ ...settings, end: e.target.value })}
              />
            </Field>
            <Field label="Pausa início">
              <Input
                type="time"
                value={settings.break_start}
                onChange={(e) => setSettings({ ...settings, break_start: e.target.value })}
              />
            </Field>
            <Field label="Pausa fim">
              <Input
                type="time"
                value={settings.break_end}
                onChange={(e) => setSettings({ ...settings, break_end: e.target.value })}
              />
            </Field>
          </div>
        </Card>

        {/* Banner & PIX */}
        <Card className="p-5 space-y-4">
          <h3 className="font-serif text-lg font-semibold text-ink">
            Banner do Autoagendamento &amp; PIX
          </h3>
          <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(settings.banner.active)}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  banner: { ...settings.banner, active: e.target.checked },
                })
              }
              className="accent-gold w-4 h-4"
            />
            Exibir banner de aviso em <code>/agendar</code>
          </label>

          <Field label="Mensagem do banner">
            <Textarea
              rows={2}
              value={settings.banner.message}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  banner: { ...settings.banner, message: e.target.value },
                })
              }
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Tipo de chave PIX">
              <Select
                value={settings.pix.type}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    pix: {
                      ...settings.pix,
                      type: e.target.value as ClinicSettings['pix']['type'],
                    },
                  })
                }
              >
                <option value="telefone">Telefone</option>
                <option value="cpf">CPF</option>
                <option value="cnpj">CNPJ</option>
                <option value="email">E-mail</option>
                <option value="aleatoria">Chave aleatória</option>
              </Select>
            </Field>
            <Field label="Chave PIX">
              <Input
                value={settings.pix.key}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    pix: { ...settings.pix, key: e.target.value },
                  })
                }
              />
            </Field>
            <Field label="Beneficiário">
              <Input
                value={settings.pix.receiver}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    pix: { ...settings.pix, receiver: e.target.value },
                  })
                }
              />
            </Field>
          </div>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" size="lg" disabled={saving}>
            <Save className="w-4 h-4" />
            {saving ? 'Salvando...' : 'Salvar configurações'}
          </Button>
        </div>
      </form>

      {/* Equipe e Permissões (somente Dona) */}
      {me?.role === 'owner' && (
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-lg font-semibold text-ink inline-flex items-center gap-2">
                <Users className="w-5 h-5 text-gold" />
                Equipe &amp; Permissões
              </h3>
              <p className="text-xs text-muted mt-0.5">
                Funcionárias que criarem conta em <code>/login</code> aparecem aqui com acesso
                limitado para você liberar somente o necessário.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {team.map((member) => (
              <div
                key={member.id}
                className="p-4 rounded-xl border border-line bg-subtle/60 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-ink">
                      {member.full_name || member.email}
                    </p>
                    <p className="text-xs text-muted">{member.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={member.role === 'owner' ? 'gold' : 'neutral'}>
                      <Shield className="w-3 h-3" />
                      {member.role === 'owner' ? 'Dona' : 'Equipe'}
                    </Badge>
                    {member.role !== 'owner' && (
                      <Button
                        size="sm"
                        variant={member.active ? 'secondary' : 'danger'}
                        onClick={() => toggleMemberActive(member)}
                      >
                        {member.active ? 'Ativa' : 'Bloqueada'}
                      </Button>
                    )}
                  </div>
                </div>

                {member.role !== 'owner' && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-line">
                    {PERMISSION_LABELS.map(({ key, label }) => {
                      const granted = Boolean(member.permissions?.[key]);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => togglePermission(member, key)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            granted
                              ? 'bg-success-bg text-success border-success/30'
                              : 'bg-white text-muted border-line-strong'
                          }`}
                        >
                          {granted ? '✓ ' : ''}
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
