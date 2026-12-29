'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Pencil, Trash2, Star, Clock } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatCents, formatCurrencyInput, parseCurrencyToCents } from '@/lib/format';
import type { Procedure, ProcedurePhoto, ProcedureCategory } from '@/lib/types';
import { Alert, Badge, Button, Card, Field, Input, Modal, Select, Textarea } from '@/components/ui';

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
  const [categories,setCategories]=useState<ProcedureCategory[]>([]);
  const [categoryId,setCategoryId]=useState('');
  const [before,setBefore]=useState<File|null>(null);
  const [after,setAfter]=useState<File|null>(null);
  const [formError,setFormError]=useState('');

  const loadProcedures = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const [procs,cats]=await Promise.all([
        supabase.from('procedures').select('*, procedure_photos(*), procedure_categories(id,name)').eq('deleted',false).order('is_featured',{ascending:false}).order('name'),
        supabase.from('procedure_categories').select('id,name').order('name'),
      ]);
      if(procs.error||cats.error)throw procs.error||cats.error;
      setItems((procs.data||[]) as unknown as ProcedureWithPhotos[]);
      setCategories(cats.data||[]);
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
    setEditing(null);setCategoryId('');setBefore(null);setAfter(null);setFormError('');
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
    setEditing(proc);setCategoryId(proc.category_id?String(proc.category_id):'');setBefore(null);setAfter(null);setFormError('');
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
    setFormError('');
    if (!name.trim()||!categoryId){setFormError('Informe o nome e selecione uma categoria.');return;}
    const existingBefore=editing?.procedure_photos?.find(p=>p.stage==='before');
    const existingAfter=editing?.procedure_photos?.find(p=>p.stage==='after');
    if((!before&&!existingBefore)||(!after&&!existingAfter)){setFormError('As fotos Antes e Depois são obrigatórias.');return;}
    if(before&&after&&before.name===after.name&&before.size===after.size&&before.lastModified===after.lastModified){setFormError('Selecione duas fotos diferentes.');return;}
    for(const photo of [before,after])if(photo&&(!['image/jpeg','image/png','image/webp'].includes(photo.type)||photo.size>5*1024*1024||photo.size===0)){
      setFormError('Use imagens JPG, PNG ou WebP de até 5 MB.');return;
    }
    setSaving(true);
    try {
      const supabase = createClient();
      const payload = {
        name: name.trim(),
        category_id: Number(categoryId),
        description: description.trim(),
        duration: Math.max(15, Number(duration) || 60),
        price: priceCents,
        promo_price: promoCents,
        return_days: Math.max(0, Number(returnDays) || 0),
        is_featured: isFeatured,
        active,
      };

      const uploaded:string[]=[];
      async function upload(file:File|null,stage:'before'|'after'){
        if(!file)return null;
        const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
        const path=`procedures/${crypto.randomUUID()}/${stage}.${ext}`;
        const {error}=await supabase.storage.from('clinic-media').upload(path,file,{contentType:file.type,upsert:false});
        if(error)throw error;
        uploaded.push(path);
        const {data}=supabase.storage.from('clinic-media').getPublicUrl(path);
        return {name:file.name,mime:file.type,storage_path:path,public_url:data.publicUrl};
      }
      let oldPaths:string[]=[];
      try{
        const pBefore=await upload(before,'before');
        const pAfter=await upload(after,'after');
        const {data,error}=await supabase.rpc('save_categorized_procedure',{p_id:editing?.id??null,p_data:payload,p_before:pBefore,p_after:pAfter});
        if(error){
          // A rejected database transaction leaves the new uploads unreferenced.
          if(error.code && uploaded.length)await supabase.storage.from('clinic-media').remove(uploaded);
          throw new Error(error.message);
        }
        oldPaths=Array.isArray(data?.replaced_paths)?data.replaced_paths:[];
      }catch(e){throw e;}
      if(oldPaths.length)await supabase.storage.from('clinic-media').remove(oldPaths);

      setOpenModal(false);
      setFeedback({ tone: 'success', text: 'Procedimento salvo com sucesso.' });
      loadProcedures();
    } catch (e) {
      setFormError(e instanceof Error?e.message:'Erro ao salvar procedimento.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(proc: ProcedureWithPhotos) {
    if (!confirm(`Remover o procedimento "${proc.name}"?`)) return;
    const supabase = createClient();
    const { error } = await supabase.rpc('archive_categorized_procedure',{p_id:proc.id});
    if (error) {
      setFeedback({ tone: 'danger', text: 'Não foi possível remover o procedimento.' });
      return;
    }
    setFeedback({ tone: 'success', text: 'Procedimento removido.' });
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
        <div className="flex flex-wrap gap-2">
        <Link href="/painel/procedimentos/categorias" className="inline-flex items-center px-3 py-2 rounded-lg border border-line-strong bg-white text-xs font-semibold text-ink">Categorias</Link>
        <Button size="sm" onClick={openNew}>
          <Plus className="w-4 h-4" />
          Novo procedimento
        </Button>
        </div>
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
            const photos = ['before','after'].map(stage=>p.procedure_photos?.find(ph=>ph.stage===stage));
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
                      <p className="text-xs mt-1 text-gold font-semibold">{p.procedure_categories?.name||'Sem categoria'}</p>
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
                    {photos.map((ph,i)=>(
                      <div key={i} className="flex flex-col gap-1 min-w-0">
                        <div className="relative w-20 h-20 rounded-lg overflow-hidden border border-line bg-subtle grid place-items-center text-xs text-muted">
                          {ph?<img src={ph.public_url} alt={i===0?'Antes':'Depois'} className="w-full h-full object-cover"/>:'Sem foto'}
                        </div>
                        <span className="text-xs font-medium text-muted">{i===0?'Antes':'Depois'}</span>
                      </div>
                    ))}
                    {photos.some(ph=>!ph)&&<p className="text-xs text-danger">Edite para cadastrar as duas etapas.</p>}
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
        onClose={() => {if(!saving)setOpenModal(false)}}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError&&<Alert tone="danger">{formError}</Alert>
          }
          <Field label="Nome do procedimento">
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Limpeza de Pele Profunda"
            />
          </Field>

          <Field label="Categoria">
            <Select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}>
              <option value="">Selecione uma categoria</option>
              {categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          {categories.length===0&&<p className="text-xs text-danger">Cadastre uma categoria em Procedimentos → Categorias.</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['before','after'] as const).map((stage,i)=>{
              const previous=editing?.procedure_photos?.find(ph=>ph.stage===stage);
              const file=stage==='before'?before:after;
              return <div className="rounded-xl border border-line p-3 space-y-2 min-w-0" key={stage}>
                <span className="block text-sm font-semibold text-ink">{i===0?'Foto do antes':'Foto do depois'} *</span>
                {previous&&!file&&<img src={previous.public_url} className="w-full h-28 object-cover rounded-lg" alt={i===0?'Antes':'Depois'}/>}
                {file&&<p className="text-xs break-all text-success">{file.name}</p>}
                <input required={!previous} aria-label={i===0?'Foto do antes':'Foto do depois'} accept="image/jpeg,image/png,image/webp" type="file" className="text-xs w-full" onChange={e=>(stage==='before'?setBefore:setAfter)(e.target.files?.[0]||null)}/>
              </div>
            })}
          </div>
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
