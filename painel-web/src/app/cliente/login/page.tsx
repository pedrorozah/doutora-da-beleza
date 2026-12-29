'use client';

import React,{Suspense,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import {createClient} from '@/lib/supabase/client';
import {Alert,Button,Card,Field,Input} from '@/components/ui';

function CustomerLogin(){
  const params=useSearchParams();
  const router=useRouter();
  const next=params.get('next')||'/agendar';
  const destination=/^\/agendar(?:\?|$)/.test(next)?next:'/agendar';
  const [signup,setSignup]=useState(false);
  const [name,setName]=useState('');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  async function submit(e:React.FormEvent){
    e.preventDefault();setError('');setMessage('');setBusy(true);
    try{
      const supabase=createClient();
      if(signup){
        const response=await fetch('/api/public/customer-auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'signup',email:email.trim(),password,name:name.trim()})});
        const data=await response.json();if(!response.ok||!data.ok)throw new Error(data.error||'Não foi possível cadastrar.');
        setSignup(false);
        setMessage('Confira seu e-mail de confirmação. Depois, entre para reservar seu horário.');
      }else{
        const {data,error}=await supabase.auth.signInWithPassword({email:email.trim(),password});
        if(error||!data.user?.email_confirmed_at)throw new Error('Confira e-mail, senha e confirmação da conta.');
        const {data:profile}=await supabase.from('profiles').select('role,active').eq('id',data.user.id).maybeSingle();
        if(profile?.role!=='customer'||!profile.active){
          await supabase.auth.signOut();
          throw new Error('Use uma conta de cliente ativa. O acesso da equipe é separado.');
        }
        router.replace(destination);router.refresh();
      }
    }catch(e){setError(e instanceof Error?e.message:'Não foi possível autenticar.');}
    finally{setBusy(false);}
  }
  return <main className="min-h-screen bg-cream flex items-center justify-center px-4 py-10"><div className="w-full max-w-md space-y-5">
    <header className="text-center"><img src="/monograma-logo.png" alt="Doutoras da Beleza" className="w-24 h-24 mx-auto object-contain rounded-full"/><h1 className="font-serif text-3xl font-bold mt-3 text-ink">Seu agendamento</h1><p className="text-sm text-muted mt-2">Entre para reservar ou alterar seu horário.</p></header>
    <Card className="p-5 sm:p-7 space-y-4">
      <div className="grid grid-cols-2 gap-2"><Button variant={!signup?'primary':'secondary'} onClick={()=>{setSignup(false);setError('')}}>Entrar</Button><Button variant={signup?'primary':'secondary'} onClick={()=>{setSignup(true);setError('')}}>Criar conta</Button></div>
      {error&&<Alert tone="danger">{error}</Alert>}{message&&<Alert tone="success">{message}</Alert>}
      <form className="space-y-4" onSubmit={submit}>
        {signup&&<Field label="Nome completo"><Input required maxLength={120} value={name} onChange={e=>setName(e.target.value)} autoComplete="name"/></Field>}
        <Field label="E-mail"><Input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></Field>
        <Field label="Senha"><Input required type="password" minLength={8} maxLength={128} autoComplete={signup?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)}/></Field>
        <Button type="submit" fullWidth disabled={busy}>{busy?'Aguarde…':signup?'Criar minha conta':'Entrar no agendamento'}</Button>
      </form>
      <a className="text-sm text-gold block text-center" href={process.env.NEXT_PUBLIC_SITE_URL||'https://doutora-da-beleza.vercel.app'}>Voltar ao site</a>
    </Card>
  </div></main>;
}
export default function Page(){return <Suspense fallback={<p className="p-6">Carregando…</p>}><CustomerLogin/></Suspense>}
