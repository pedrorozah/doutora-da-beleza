'use client';
import React,{useEffect,useCallback,useState} from 'react';
import Link from 'next/link';
import {Plus,Pencil,Trash2,ArrowLeft} from 'lucide-react';
import {createClient} from '@/lib/supabase/client';
import {Alert,Button,Card,Field,Input,Modal} from '@/components/ui';
import type {ProcedureCategory} from '@/lib/types';

export default function Categories(){
  const [items,setItems]=useState<ProcedureCategory[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [formError,setFormError]=useState('');
  const [message,setMessage]=useState('');
  const [open,setOpen]=useState(false);
  const [editing,setEditing]=useState<ProcedureCategory|null>(null);
  const [name,setName]=useState('');
  const [saving,setSaving]=useState(false);
  const load=useCallback(async()=>{
    setLoading(true);
    const {data,error}=await createClient().from('procedure_categories').select('id,name').order('name');
    if(error)setError('Não foi possível carregar categorias.');
    else{setItems(data||[]);setError('');}setLoading(false);
  },[]);
  useEffect(()=>{void load()},[load]);
  function show(category:ProcedureCategory|null){setEditing(category);setName(category?.name||'');setFormError('');setOpen(true)}
  async function save(e:React.FormEvent){
    e.preventDefault();if(!name.trim())return;
    setSaving(true);setFormError('');
    try{
      const supabase=createClient();
      const {error}=editing?await supabase.from('procedure_categories').update({name:name.trim()}).eq('id',editing.id).select('id').single()
        :await supabase.from('procedure_categories').insert({name:name.trim()}).select('id').single();
      if(error)throw error;
      setOpen(false);setMessage('Categoria salva.');await load();
    }catch(e){const code=(e as {code?:string})?.code;setFormError(code==='23505'?'Já existe uma categoria com esse nome.':'Não foi possível salvar a categoria. Verifique suas permissões.')}
    finally{setSaving(false)}
  }
  async function remove(category:ProcedureCategory){
    if(!confirm(`Excluir a categoria "${category.name}"?`))return;
    const {error}=await createClient().from('procedure_categories').delete().eq('id',category.id).select('id').single();
    if(error){setError(error.code==='23503'?'Esta categoria está vinculada a procedimentos. Reclassifique-os antes de excluir.':'Não foi possível excluir a categoria.');return}
    setMessage('Categoria excluída.');await load();
  }
  return <div className="space-y-5">
    <Link href="/painel/procedimentos" className="flex gap-2 items-center text-sm font-semibold text-muted"><ArrowLeft className="w-4 h-4"/> Procedimentos</Link>
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-serif text-2xl sm:text-3xl font-semibold text-ink">Categorias</h2><Button onClick={()=>show(null)}><Plus className="w-4 h-4"/>Nova categoria</Button></div>
    {error&&<Alert tone="danger">{error}</Alert>}{message&&<Alert tone="success">{message}</Alert>}
    {loading?<Card className="p-5">Carregando categorias…</Card>:items.length===0?<Card className="p-5">Nenhuma categoria cadastrada.</Card>:<Card className="divide-y divide-line">
      {items.map(c=><div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-3"><strong className="text-ink break-words min-w-0">{c.name}</strong><div className="flex gap-2"><Button size="sm" variant="secondary" onClick={()=>show(c)}><Pencil className="w-4 h-4"/>Editar</Button><Button size="sm" variant="danger" onClick={()=>remove(c)}><Trash2 className="w-4 h-4"/>Excluir</Button></div></div>)}
    </Card>}
    <Modal open={open} onClose={()=>{if(!saving)setOpen(false)}} title={editing?'Editar categoria':'Nova categoria'}>
      <form className="space-y-4" onSubmit={save}>{formError&&<Alert tone="danger">{formError}</Alert>}<Field label="Nome da categoria"><Input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} /></Field><Button fullWidth disabled={saving} type="submit">{saving?'Salvando…':'Salvar categoria'}</Button></form>
    </Modal>
  </div>
}
