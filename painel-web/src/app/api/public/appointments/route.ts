import { NextRequest } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/server';
import { publicJson, publicOptions } from '@/lib/cors';
import { getVerifiedCustomer } from '@/lib/customer-auth';
import { buildWhatsappLink, formatCents, formatDateBR, normalizePhone } from '@/lib/format';
import type { ClinicSettings } from '@/lib/types';

export async function OPTIONS(){ return publicOptions(); }

export async function GET(request: NextRequest) {
  try {
    const user=await getVerifiedCustomer(request);
    if(!user) return publicJson({error:'Entre com uma conta de cliente confirmada.'},401);
    const supabase=createAdminSupabase();
    const [client,appointment]=await Promise.all([
      supabase.from('clients').select('name,phone,birth_date').eq('customer_user_id',user.id).maybeSingle(),
      supabase.from('appointments').select('id,procedure_name,procedure_ids,start_at,end_at,price,received')
        .eq('customer_user_id',user.id).eq('status','agendado').maybeSingle(),
    ]);
    if(client.error||appointment.error) return publicJson({error:'Não foi possível consultar seu agendamento.'},500);
    return publicJson({client:client.data||{name:user.name,phone:'',birth_date:''},appointment:appointment.data});
  }catch{return publicJson({error:'Não foi possível consultar seu agendamento.'},500);}
}

export async function POST(request: NextRequest) {
  try {
    const user=await getVerifiedCustomer(request);
    if(!user) return publicJson({error:'Entre com uma conta de cliente confirmada.'},401);
    const body=await request.json();
    const name=String(body.name||'').trim();
    const rawPhone=String(body.phone||'').replace(/\D/g,'');
    const phone=normalizePhone(rawPhone);
    const birth=String(body.birth_date||'').trim();
    const start=String(body.start||'').trim();
    const notes=String(body.notes||'').trim();
    const ids=Array.isArray(body.procedure_ids)?body.procedure_ids.map(Number):[];
    const replacement=body.replace_id==null?null:Number(body.replace_id);
    if(!name||name.length>120||!/^\d{10,11}$/.test(phone)||!([10,11].includes(rawPhone.length)||([12,13].includes(rawPhone.length)&&rawPhone.startsWith('55')))||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(start)||notes.length>1000||
      (birth&&!/^\d{4}-\d{2}-\d{2}$/.test(birth))||!ids.length||ids.length>30||
      ids.some((n:number)=>!Number.isSafeInteger(n)||n<1)||new Set(ids).size!==ids.length||
      (replacement!==null&&(!Number.isSafeInteger(replacement)||replacement<1)))
      return publicJson({error:'Confira os dados e selecione procedimentos e horário válidos.'},400);
    const supabase=createAdminSupabase();
    const {data:settingsRow,error:settingsError}=await supabase.from('settings').select('value').eq('id',1).single();
    if(settingsError||!settingsRow) return publicJson({error:'Configurações indisponíveis.'},500);
    const {data:result,error}=await supabase.rpc('book_customer_appointment',{
      p_user:user.id,p_name:name,p_phone:phone,p_birth:birth,p_start:start,p_procedures:ids,p_notes:notes,p_replace_id:replacement,
    });
    if(error||!result){
      const errors:Record<string,[string,number]>={
        AUTH_REQUIRED:['Entre com uma conta de cliente confirmada.',401],
        REPLACE_REQUIRED:['Você já possui um agendamento. Confirme a substituição após recarregar.',409],
        REPLACE_CHANGED:['Seu agendamento mudou. Recarregue a página antes de tentar novamente.',409],
        CONTACT_CLINIC:['Este atendimento já ocorreu ou possui pagamento registrado. Fale com o estúdio para reagendar.',409],
        SLOT_TAKEN:['Este horário não está mais disponível. Escolha outro.',409],
        INVALID_TIME:['Escolha um horário futuro no expediente da clínica.',400],
        INVALID_PROCEDURES:['Um ou mais procedimentos estão indisponíveis.',400],
        INVALID_DATA:['Confira os dados do agendamento.',400],
      };
      const mapped=errors[error?.message||''];
      return publicJson({error:mapped?.[0]||'Não foi possível concluir o agendamento.',code:mapped?error?.message:undefined},mapped?.[1]||500);
    }
    const settings=settingsRow.value as ClinicSettings;
    const template=settings.wpp_templates?.public_confirmation||'Olá! Agendei {procedimento} para {data} às {horario} ({valor}).';
    const msg=template.replaceAll('{cliente}',name).replaceAll('{procedimento}',result.procedure_name)
      .replaceAll('{data}',formatDateBR(start)).replaceAll('{horario}',start.slice(11,16))
      .replaceAll('{valor}',formatCents(result.price)).replaceAll('{clinica}',settings.profile?.name||'Doutora da Beleza')
      .replaceAll('{chave_pix}',settings.pix?.key||'');
    return publicJson({ok:true,appointment_id:result.appointment_id,replaced:result.replaced,
      whatsapp_link:buildWhatsappLink(settings.profile?.phone||'',msg)});
  }catch{return publicJson({error:'Dados inválidos ou serviço indisponível.'},400);}
}
