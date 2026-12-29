import { createAdminSupabase } from '@/lib/supabase/server';
import { publicJson, publicOptions } from '@/lib/cors';
import { formatPhone } from '@/lib/format';
import type { ClinicSettings } from '@/lib/types';

export async function OPTIONS() {
  return publicOptions();
}

export async function GET() {
  try {
    const supabase = createAdminSupabase();
    const { data, error } = await supabase
      .from('settings')
      .select('value')
      .eq('id', 1)
      .single();

    if (error || !data) {
      return publicJson({ error: 'Configurações não encontradas.' }, 500);
    }

    const settings = data.value as ClinicSettings;
    const phone = settings.profile?.phone || '';
    const formattedPhone = formatPhone(phone);

    return publicJson({
      clinic_name: settings.profile?.name || 'Doutora da Beleza',
      professional_name: settings.profile?.name || 'Doutora da Beleza',
      phone,
      formatted_phone: formattedPhone,
      settings: {
        ...settings,
        profile: {
          ...settings.profile,
          formatted_phone: formattedPhone,
        },
      },
    });
  } catch {
    return publicJson({ error: 'Não foi possível carregar as informações.' }, 500);
  }
}
