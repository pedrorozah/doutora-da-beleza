import { createClient } from '@supabase/supabase-js';
import { createAdminSupabase } from '@/lib/supabase/server';
import { publicJson, publicOptions } from '@/lib/cors';

export async function OPTIONS(){ return publicOptions(); }

// The Astro site has a different origin from the panel. Use a short-lived access token
// in memory (never pass it in a URL or expose the server secret).
export async function POST(request: Request) {
  try {
    const body=await request.json();
    const email=String(body.email||'').trim();
    const password=String(body.password||'');
    const name=String(body.name||'').trim();
    if(!email || email.length>254 || password.length<8 || password.length>128)
      return publicJson({error:'Informe e-mail e senha de pelo menos 8 caracteres.'},400);
    const supabase=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{
      auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
    });
    if(body.mode==='signup'){
      const {error:ready}=await createAdminSupabase().from('procedure_categories').select('id').limit(1);
      if(ready)return publicJson({error:'O cadastro de clientes ainda não está disponível neste ambiente.'},503);
      if(!name || name.length>120) return publicJson({error:'Informe seu nome completo.'},400);
      const {error}=await supabase.auth.signUp({email,password,options:{data:{full_name:name}}});
      if(error) return publicJson({error:'Não foi possível cadastrar. Confira os dados ou tente mais tarde.'},400);
      return publicJson({ok:true,message:'Confira seu e-mail para confirmar a conta; depois entre nesta página.'});
    }
    if(body.mode!=='login') return publicJson({error:'Ação inválida.'},400);
    const {data,error}=await supabase.auth.signInWithPassword({email,password});
    if(error || !data.session || !data.user?.email_confirmed_at)
      return publicJson({error:'Não foi possível entrar. Verifique sua senha e confirme o e-mail.'},401);
    const {data:profile}=await createAdminSupabase().from('profiles').select('role,active')
      .eq('id',data.user.id).maybeSingle();
    if(profile?.role!=='customer'||!profile.active) return publicJson({error:'Use uma conta ativa de cliente.'},403);
    return publicJson({ok:true,access_token:data.session.access_token});
  }catch{return publicJson({error:'Não foi possível autenticar agora.'},400);}
}
