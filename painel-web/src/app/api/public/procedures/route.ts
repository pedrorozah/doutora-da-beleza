import { createAdminSupabase } from '@/lib/supabase/server';
import { publicJson, publicOptions } from '@/lib/cors';

export async function OPTIONS() {
  return publicOptions();
}

export async function GET() {
  try {
    const supabase = createAdminSupabase();
    const { data: procedures, error } = await supabase
      .from('procedures')
      .select(
        'id, name, description, duration, price, promo_price, is_featured, procedure_photos(id, public_url, position)'
      )
      .eq('active', true)
      .eq('deleted', false)
      .order('is_featured', { ascending: false })
      .order('name', { ascending: true });

    if (error) {
      return publicJson({ error: 'Não foi possível listar procedimentos.' }, 500);
    }

    const formatted = (procedures || []).map((p) => {
      const photos = [...(p.procedure_photos || [])]
        .sort((a, b) => a.position - b.position)
        .map((ph) => ({ id: ph.id, url: ph.public_url }));

      return {
        id: p.id,
        name: p.name,
        description: p.description,
        duration: p.duration,
        price: p.price,
        promo_price: p.promo_price,
        is_featured: p.is_featured ? 1 : 0,
        photo_url: photos[0]?.url || '',
        photos,
      };
    });

    return publicJson({ procedures: formatted });
  } catch {
    return publicJson({ error: 'Erro interno ao buscar procedimentos.' }, 500);
  }
}
