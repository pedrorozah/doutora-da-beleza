'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Star, ImagePlus, Clock } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatCents, formatCurrencyInput, parseCurrencyToCents } from '@/lib/format';
import type { Procedure, ProcedurePhoto } from '@/lib/types';
import { Alert, Badge, Button, Card, Field, Input, Modal, Textarea } from '@/components/ui';

interface ProcedureWithPhotos extends Procedure {
  procedure_photos?: ProcedurePhoto[];
}

export default function ProcedimentosPage() {
  const [items, setItems] = useState<ProcedureWithPhotos[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null
  );

  // Modal de edição/criação
  const [openModal, setOpenModal] = useState(false);
  const [editing, setEditing] = useState<ProcedureWithPhotos | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState('60');
  const [priceCents, setPriceCents] = useState(0);
  const [promoCents, setPromoCents] = useState(0);
  const [returnDays, setReturnDays] = useState('0');
  const [isFeatured, setIsFeatured] = useState(false);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const loadProcedures = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('procedures')
        .select('*, procedure_photos(*)')
        .eq('deleted', false)
        .order('is_featured', { ascending: false })
        .order('name', { ascending: true });
      if (error) throw error;
      setItems((data || []) as ProcedureWithPhotos[]);
    } catch {
      setFeedback({ tone: 'danger', text: 'Não foi possível carregar procedimentos.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProcedures();
  }, [loadProcedures]);

  function openNew() {
    setEditing(null);
    setName('');
    setDescription('');
    setDuration('60');
    setPriceCents(0);
    setPromoCents(0);
    setReturnDays('0');
    setIsFeatured(false);
    setActive(true);
    setOpenModal(true);
  }

  function openEdit(proc: ProcedureWithPhotos) {
    setEditing(proc);
    setName(proc.name);
    setDescription(proc.description || '');
    setDuration(String(proc.duration));
    setPriceCents(proc.price);
    setPromoCents(proc.promo_price || 0);
    setReturnDays(String(proc.return_days || 0));
    setIsFeatured(Boolean(proc.is_featured));
    setActive(Boolean(proc.active));
    setOpenModal(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const supabase = createClient();
      const payload = {
        name: name.trim(),
        description: description.trim(),
        duration: Math.max(15, Number(duration) || 60),
        price: priceCents,
        promo_price: promoCents,
        return_days: Math.max(0, Number(returnDays) || 0),
        is_featured: isFeatured,
        active,
      };

      if (editing) {
        const { error } = await supabase.from('procedures').update(payload).eq('id', editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('procedures').insert(payload);
        if (error) throw error;
      }

      setOpenModal(false);
      setFeedback({ tone: 'success', text: 'Procedimento salvo com sucesso.' });
      loadProcedures();
    } catch {
      setFeedback({ tone: 'danger', text: 'Erro ao salvar procedimento.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(proc: ProcedureWithPhotos) {
    if (!confirm(`Remover o procedimento "${proc.name}"?`)) return;
    const supabase = createClient();
    const { error } = await supabase
      .from('procedures')
      .update({ deleted: true, active: false })
      .eq('id', proc.id);
    if (error) {
      setFeedback({ tone: 'danger', text: 'Não foi possível remover o procedimento.' });
      return;
    }
    setFeedback({ tone: 'success', text: 'Procedimento removido.' });
    loadProcedures();
  }

  async function handleUploadPhoto(proc: ProcedureWithPhotos, file: File) {
    const currentPhotos = proc.procedure_photos || [];
    if (currentPhotos.length >= 6) {
      setFeedback({ tone: 'danger', text: 'Máximo de 6 fotos por procedimento.' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFeedback({ tone: 'danger', text: 'A imagem deve ter no máximo 5 MB.' });
      return;
    }

    setUploadingPhoto(true);
    try {
      const supabase = createClient();
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const storagePath = `procedures/${proc.id}/${Date.now()}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from('clinic-media')
        .upload(storagePath, file, { contentType: file.type, upsert: false });
      if (uploadErr) throw uploadErr;

      const { data: pub } = supabase.storage.from('clinic-media').getPublicUrl(storagePath);

      const { error: dbErr } = await supabase.from('procedure_photos').insert({
        procedure_id: proc.id,
        name: file.name,
        mime: file.type || 'image/jpeg',
        storage_path: storagePath,
        public_url: pub.publicUrl,
        position: currentPhotos.length,
      });
      if (dbErr) throw dbErr;

      setFeedback({ tone: 'success', text: 'Foto adicionada com sucesso.' });
      loadProcedures();
    } catch {
      setFeedback({ tone: 'danger', text: 'Não foi possível enviar a foto.' });
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleRemovePhoto(photo: ProcedurePhoto) {
    const supabase = createClient();
    await supabase.storage.from('clinic-media').remove([photo.storage_path]);
    await supabase.from('procedure_photos').delete().eq('id', photo.id);
    loadProcedures();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-ink">
            Procedimentos
          </h2>
          <p className="text-sm text-muted">
            Catálogo exibido no site institucional e no autoagendamento
          </p>
        </div>
        <Button size="sm" onClick={openNew}>
          <Plus className="w-4 h-4" />
          Novo procedimento
        </Button>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

      {loading ? (
        <Card className="p-8 text-center text-sm text-muted">Carregando procedimentos...</Card>
      ) : items.length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <p className="font-serif text-lg text-ink">Nenhum procedimento cadastrado</p>
          <p className="text-sm text-muted">
            Cadastre o primeiro serviço para liberar o autoagendamento em <code>/agendar</code>.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((p) => {
            const photos = [...(p.procedure_photos || [])].sort((a, b) => a.position - b.position);
            return (
              <Card key={p.id} className="p-4 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-semibold text-ink">{p.name}</h3>
                        {p.is_featured && (
                          <Badge tone="gold">
                            <Star className="w-3 h-3" /> Destaque
                          </Badge>
                        )}
                        {!p.active && <Badge tone="neutral">Inativo</Badge>}
                      </div>
                      <p className="text-xs text-muted mt-1 inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> {p.duration} min
                        {p.return_days > 0 && ` · Retorno em ${p.return_days} dias`}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      {p.promo_price > 0 ? (
                        <>
                          <p className="text-xs text-muted line-through">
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
                  </div>

                  {p.description && (
                    <p className="text-xs text-ink-soft line-clamp-2">{p.description}</p>
                  )}

                  {/* Galeria de fotos */}
                  <div className="flex flex-wrap items-center gap-2">
                    {photos.map((ph) => (
                      <div
                        key={ph.id}
                        className="relative w-14 h-14 rounded-lg overflow-hidden border border-line group"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={ph.public_url}
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(ph)}
                          aria-label="Excluir foto"
                          className="absolute inset-0 bg-ink/60 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}

                    {photos.length < 6 && (
                      <label className="w-14 h-14 rounded-lg border border-dashed border-line-strong flex flex-col items-center justify-center text-muted hover:border-gold hover:text-gold cursor-pointer">
                        <ImagePlus className="w-4 h-4" />
                        <span className="text-[10px] mt-0.5">
                          {uploadingPhoto ? '...' : 'Foto'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          disabled={uploadingPhoto}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadPhoto(p, f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
                  <Button size="sm" variant="secondary" onClick={() => openEdit(p)}>
                    <Pencil className="w-3.5 h-3.5" />
                    Editar
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => handleDelete(p)}>
                    <Trash2 className="w-3.5 h-3.5" />
                    Excluir
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={openModal}
        title={editing ? 'Editar procedimento' : 'Novo procedimento'}
        onClose={() => setOpenModal(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Nome do procedimento">
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Limpeza de Pele Profunda"
            />
          </Field>

          <Field label="Descrição">
            <Textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Benefícios e detalhes exibidos para a cliente..."
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Valor padrão (R$)">
              <Input
                inputMode="numeric"
                value={formatCurrencyInput(priceCents)}
                onChange={(e) => setPriceCents(parseCurrencyToCents(e.target.value))}
              />
            </Field>
            <Field label="Valor promocional (R$)" hint="Deixe 0,00 se não houver promoção">
              <Input
                inputMode="numeric"
                value={formatCurrencyInput(promoCents)}
                onChange={(e) => setPromoCents(parseCurrencyToCents(e.target.value))}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Duração (minutos)">
              <Input
                type="number"
                min={15}
                step={15}
                required
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              />
            </Field>
            <Field label="Retorno CRM (dias)" hint="0 = sem lembrete">
              <Input
                type="number"
                min={0}
                value={returnDays}
                onChange={(e) => setReturnDays(e.target.value)}
              />
            </Field>
          </div>

          <div className="flex flex-wrap gap-5 pt-1">
            <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="accent-gold w-4 h-4"
              />
              Exibir em destaque
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="accent-gold w-4 h-4"
              />
              Ativo no catálogo público
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpenModal(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
