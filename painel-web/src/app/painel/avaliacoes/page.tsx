'use client';
import {useCallback,useEffect,useState} from 'react';
import {Alert,Button,Card,Badge} from '@/components/ui';
import {formatDateBR} from '@/lib/format';
interface Review{id:number;rating:number;client_name:string;procedure_name:string;comment:string;created_at:string;approved:boolean;photos:{id:number;stage:string;url:string}[]}
export default function ReviewModeration(){
  const [reviews,setReviews]=useState<Review[]>([]);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState<number|null>(null);
  const load=useCallback(async()=>{
    try{const res=await fetch('/api/panel/reviews',{cache:'no-store'});const data=await res.json();if(!res.ok)throw new Error(data.error);setReviews(data.reviews);setError('')}
    catch(e){setError(e instanceof Error?e.message:'Não foi possível carregar avaliações.')}
    finally{setLoading(false)}
  },[]);
  useEffect(()=>{void load()},[load]);
  async function moderate(r:Review){setBusy(r.id);try{const res=await fetch('/api/panel/reviews',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:r.id,approved:!r.approved})});const d=await res.json();if(!res.ok)throw new Error(d.error);await load()}catch(e){setError(e instanceof Error?e.message:'Erro ao moderar.')}finally{setBusy(null)}}
  return <div className="space-y-5"><h2 className="font-serif text-3xl font-semibold text-ink">Avaliações</h2>{error&&<Alert tone="danger">{error}</Alert>}{loading?<Card className="p-5">Carregando…</Card>:reviews.length===0?<Card className="p-5">Nenhuma avaliação recebida.</Card>:reviews.map(r=><Card key={r.id} className="p-4 space-y-3"><div className="flex flex-wrap gap-2 justify-between"><div><p className="text-gold text-lg" aria-label={r.rating+' de 5 estrelas'}>{'★'.repeat(r.rating)}{'☆'.repeat(5-r.rating)}</p><strong>{r.procedure_name||'Procedimento não identificado'}</strong><p className="text-xs text-muted">{formatDateBR(r.created_at)}</p></div><Badge tone={r.approved?'success':'neutral'}>{r.approved?'Aprovado':'Pendente'}</Badge></div><p className="text-sm whitespace-pre-wrap break-words">{r.comment}</p><div className="flex gap-3 flex-wrap">{r.photos.filter(p=>p.url).map(p=><a key={p.id} target="_blank" rel="noreferrer" href={p.url} className="text-xs text-muted"><img className="w-24 h-24 rounded-lg object-cover" src={p.url} alt={p.stage==='before'?'Antes':'Depois'}/>{p.stage==='before'?'Antes':'Depois'}</a>)}</div><Button variant={r.approved?'secondary':'primary'} disabled={busy!==null} onClick={()=>moderate(r)}>{r.approved?'Ocultar do site':'Aprovar avaliação'}</Button></Card>)}</div>
}
