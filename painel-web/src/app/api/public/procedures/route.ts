import { createAdminSupabase } from '@/lib/supabase/server';
import { publicJson, publicOptions } from '@/lib/cors';
export async function OPTIONS(){return publicOptions()}
export async function GET(){
  try{
    const supabase=createAdminSupabase();
    const [procedures,categories]=await Promise.all([
      supabase.from('procedures').select('id,name,description,duration,price,promo_price,is_featured,category_id,procedure_photos(id,public_url,storage_path,position,stage)')
        .eq('active',true).eq('deleted',false).order('is_featured',{ascending:false}).order('name'),
      supabase.from('procedure_categories').select('id,name').order('name')
    ]);
    if(procedures.error||categories.error)return publicJson({error:'Não foi possível listar procedimentos.'},500);
    const names=new Map((categories.data||[]).map(c=>[c.id,c.name]));
    return publicJson({categories:categories.data||[],procedures:(procedures.data||[]).map(p=>{
      const rank=(stage:string|null)=>stage==='before'?0:stage==='after'?1:2;
      const photos=[...(p.procedure_photos||[])].sort((a,b)=>rank(a.stage)-rank(b.stage)||a.position-b.position)
        .map(ph=>({id:ph.id,url:ph.stage?supabase.storage.from('clinic-media').getPublicUrl(ph.storage_path).data.publicUrl:ph.public_url,stage:ph.stage}));
      return {id:p.id,name:p.name,description:p.description,duration:p.duration,price:p.price,promo_price:p.promo_price,
        is_featured:p.is_featured?1:0,category:p.category_id?String(p.category_id):'',category_name:names.get(p.category_id)||'Sem categoria',
        photo_url:photos[0]?.url||'',photos};
    })});
  }catch{return publicJson({error:'Erro interno ao buscar procedimentos.'},500)}
}
