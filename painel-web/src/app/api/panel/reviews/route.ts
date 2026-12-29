import {NextResponse} from 'next/server';
import {getCurrentMember,hasPermission} from '@/lib/auth';
import {createAdminSupabase} from '@/lib/supabase/server';
export async function GET(){
  try{
    if(!hasPermission(await getCurrentMember(),'testimonials'))return NextResponse.json({error:'Acesso negado.'},{status:403});
    const supabase=createAdminSupabase();
    const {data,error}=await supabase.from('testimonials').select('id,rating,client_name,procedure_name,comment,created_at,approved,photo_consent_at,testimonial_photos(id,stage,storage_path,public_url)').order('created_at',{ascending:false});
    if(error)throw error;
    const reviews=await Promise.all((data||[]).map(async r=>{
      const photos=await Promise.all((r.testimonial_photos||[]).map(async p=>{
        const {data}=p.public_url?{data:{signedUrl:p.public_url}}:await supabase.storage.from('clinic-review-media').createSignedUrl(p.storage_path,300);
        return {id:p.id,stage:p.stage,url:data?.signedUrl||''};
      }));
      return {id:r.id,rating:r.rating,client_name:r.client_name,procedure_name:r.procedure_name,comment:r.comment,created_at:r.created_at,approved:r.approved,photos};
    }));
    return NextResponse.json({reviews},{headers:{'Cache-Control':'no-store'}});
  }catch{return NextResponse.json({error:'Erro ao consultar avaliações.'},{status:500})}
}
export async function PATCH(request:Request){
  try{
    if(!hasPermission(await getCurrentMember(),'testimonials'))return NextResponse.json({error:'Acesso negado.'},{status:403});
    const {id,approved}=await request.json();
    if(!Number.isSafeInteger(id)||typeof approved!=='boolean')return NextResponse.json({error:'Dados inválidos.'},{status:400});
    const {error}=await createAdminSupabase().from('testimonials').update({approved}).eq('id',id).select('id').single();
    if(error)throw error;
    return NextResponse.json({ok:true});
  }catch{return NextResponse.json({error:'Erro ao moderar avaliação.'},{status:500})}
}
