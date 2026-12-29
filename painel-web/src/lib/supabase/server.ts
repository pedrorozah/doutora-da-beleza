import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

export async function createServerSupabase() {
  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      'Variáveis NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY não configuradas.'
    );
  }

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Chamado em Server Component onde set-cookie é ignorado; middleware renova a sessão.
        }
      },
    },
  });
}

/**
 * Cliente privilegiado (server-only) usado exclusivamente em rotas públicas controladas
 * (ex: /api/public/info, /api/public/available-slots, POST /api/public/appointments)
 * onde visitantes anônimos não devem ter acesso direto às tabelas via RLS.
 */
export function createAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const isPreview = process.env.VERCEL_ENV === 'preview';
  if (isPreview && url !== 'https://gbxkiypqzuboruhxkrnp.supabase.co') throw new Error('Supabase de homologação não configurado.');
  const secretKey = isPreview ? process.env.SUPABASE_TEST_SECRET_KEY : process.env.SUPABASE_SECRET_KEY;

  if (!url || !secretKey) {
    throw new Error(
      'Variáveis NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY são obrigatórias no servidor.'
    );
  }

  return createSupabaseAdmin(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
