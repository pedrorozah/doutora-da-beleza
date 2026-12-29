import { NextResponse } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/server';

export async function GET() {
  const hasUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const hasPublishable = Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  const hasSecret = Boolean(process.env.VERCEL_ENV === 'preview' ? process.env.SUPABASE_TEST_SECRET_KEY : process.env.SUPABASE_SECRET_KEY);

  if (!hasUrl || !hasPublishable || !hasSecret) {
    return NextResponse.json(
      {
        ok: false,
        stage: 'env',
        message: 'Variáveis do Supabase pendentes no ambiente.',
        env: { hasUrl, hasPublishable, hasSecret },
      },
      { status: 500 }
    );
  }

  try {
    const supabase = createAdminSupabase();
    const { data, error } = await supabase.from('settings').select('id').eq('id', 1).single();
    if (error) {
      return NextResponse.json(
        {
          ok: false,
          stage: 'schema',
          message:
            'Conexão feita, mas a tabela settings ainda não existe. Rode o arquivo 001_initial_schema.sql no SQL Editor do Supabase.',
          detail: error.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      stage: 'ready',
      message: 'Conectado ao Supabase com sucesso!',
      settingsId: data.id,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        stage: 'connection',
        message: err instanceof Error ? err.message : 'Erro ao conectar no Supabase.',
      },
      { status: 500 }
    );
  }
}
