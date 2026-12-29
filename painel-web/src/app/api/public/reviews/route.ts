import { NextRequest } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/server';
import { getVerifiedCustomer, REVIEW_TOKEN } from '@/lib/customer-auth';
import { publicJson, publicOptions } from '@/lib/cors';
import { randomUUID } from 'node:crypto';

export async function OPTIONS(){return publicOptions()}

async function getPending(userId:string,token:string|null){
  const supabase=createAdminSupabase();
  let query=supabase.from('appointments').select('id,procedure_name,start_at,customer_user_id')
    .eq('status','concluido');
  if(token) query=query.eq('review_token',token);
  else query=query.eq('customer_user_id',userId);
  const {data,error}=await query.order('start_at',{ascending:false});
  if(error)throw error;
  const owned=(data||[]).filter(a=>a.customer_user_id===userId||Boolean(token&&a.customer_user_id===null));
  if(!owned.length)return [];
  const reviews=await supabase.from('testimonials').select('appointment_id').in('appointment_id',owned.map(a=>a.id));
  if(reviews.error)throw reviews.error;
  const done=new Set((reviews.data||[]).map(t=>t.appointment_id));
  return owned.filter(a=>!done.has(a.id)).map(({id,procedure_name,start_at})=>({id,procedure_name,start_at}));
}

export async function GET(request:NextRequest){
  try{
    const user=await getVerifiedCustomer(request);
    if(!user)return publicJson({error:'Entre com sua conta de cliente confirmada.'},401);
    const token=request.nextUrl.searchParams.get('token');
    if(token&&!REVIEW_TOKEN.test(token))return publicJson({pending:[]});
    return publicJson({pending:await getPending(user.id,token)});
  }catch{return publicJson({error:'Não foi possível consultar suas avaliações.'},500)}
}

const MAX_IMAGE=480*1024;
export async function POST(request:NextRequest){
  const uploaded:string[]=[];
  let submitted=false;
  // If the RPC response is ambiguous, avoid removing objects potentially committed.
  let commitAttempted=false;
  const supabase=createAdminSupabase();
  try{
    const user=await getVerifiedCustomer(request);
    if(!user)return publicJson({error:'Entre com sua conta de cliente confirmada.'},401);
    if(Number(request.headers.get('content-length')||0)>4_200_000)return publicJson({error:'Fotos acima do limite de envio.'},413);
    const body=await request.json();
    const token=body.token==null||body.token===''?null:String(body.token);
    const appointment=Number(body.appointment_id),rating=Number(body.rating),comment=String(body.comment||'').trim();
    const input=body.photos??[];
    if((token&&!REVIEW_TOKEN.test(token))||!Number.isSafeInteger(appointment)||appointment<1||
      !Number.isInteger(rating)||rating<1||rating>5||comment.length<3||comment.length>1000||
      !Array.isArray(input)||input.length>6||(input.length>0&&body.photo_consent!==true))
      return publicJson({error:'Confira a nota, o comentário e a autorização das fotos.'},400);
    const pending=await getPending(user.id,token);
    if(!pending.some(a=>a.id===appointment))return publicJson({error:'Não há avaliação pendente para este atendimento.'},409);

    const photos:{stage:'before'|'after';bytes:Buffer}[]=[];
    for(const photo of input){
      const stage=photo?.stage;
      const data=typeof photo?.data==='string'?photo.data:'';
      if((stage!=='before'&&stage!=='after')||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(data)||data.length>MAX_IMAGE*4/3+64)
        return publicJson({error:'Foto inválida. Use uma imagem válida de antes ou depois.'},400);
      const bytes=Buffer.from(data.split(',')[1],'base64');
      if(bytes.length<4||bytes.length>MAX_IMAGE||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)
        return publicJson({error:'Foto JPEG inválida ou muito grande.'},400);
      photos.push({stage,bytes});
    }
    const records=[];
    for(const photo of photos){
      const path=`${user.id}/${randomUUID()}.jpg`;
      const {error}=await supabase.storage.from('clinic-review-media').upload(path,photo.bytes,{contentType:'image/jpeg',upsert:false});
      if(error)throw error;
      uploaded.push(path);records.push({stage:photo.stage,storage_path:path});
    }
    commitAttempted=true;
    const {data,error}=await supabase.rpc('submit_appointment_review',{
      p_user:user.id,p_appointment:appointment,p_token:token,p_rating:rating,p_comment:comment,
      p_consent:body.photo_consent===true,p_photos:records,
    });
    if(error){
      // PostgreSQL business/constraint errors are definitive rollbacks.
      if(error.code&&/^(P0001|23\d{3})$/.test(error.code))commitAttempted=false;
      if(error.message==='NO_PENDING_REVIEW'||error.code==='23505')return publicJson({error:'Este atendimento já foi avaliado ou não está disponível.'},409);
      if(error.message==='AUTH_REQUIRED')return publicJson({error:'Entre novamente na sua conta.'},401);
      return publicJson({error:'Não foi possível gravar a avaliação.'},500);
    }
    submitted=true;
    return publicJson({ok:true,id:data},201);
  }catch{return publicJson({error:'Não foi possível enviar a avaliação.'},500)}
  finally{
    if(!submitted&&!commitAttempted&&uploaded.length)await supabase.storage.from('clinic-review-media').remove(uploaded).catch(()=>{});
  }
}
