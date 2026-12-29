import { createAdminSupabase } from '@/lib/supabase/server';
import { publicJson, publicOptions } from '@/lib/cors';

export async function OPTIONS(){return publicOptions()}
export async function GET() {
  try {
    const supabase = createAdminSupabase();
    const { data, error } = await supabase.from('testimonials')
      .select('id,client_name,rating,procedure_name,comment,avatar_url,created_at,photo_consent_at,testimonial_photos(id,stage,public_url,storage_path,position)')
      .eq('approved',true).order('created_at',{ascending:false});
    if(error)return publicJson({error:'Não foi possível carregar depoimentos.'},500);
    const testimonials=await Promise.all((data||[]).map(async t=>{
      const photos=t.photo_consent_at?await Promise.all([...(t.testimonial_photos||[])].sort((a,b)=>a.position-b.position)
        .map(async ph=>{
          if(ph.public_url)return {id:ph.id,stage:ph.stage,url:ph.public_url};
          const {data}=await supabase.storage.from('clinic-review-media').createSignedUrl(ph.storage_path,300);
          return {id:ph.id,stage:ph.stage,url:data?.signedUrl||''};
        })):[];
      return {id:t.id,client_name:t.client_name,rating:t.rating,procedure_name:t.procedure_name,comment:t.comment,
        avatar_url:t.avatar_url,created_at:t.created_at,photos:photos.filter(p=>p.url)};
    }));
    return publicJson({testimonials});
  }catch{return publicJson({error:'Erro ao carregar depoimentos.'},500)}
}
