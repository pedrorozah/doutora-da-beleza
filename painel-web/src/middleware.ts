import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  // A preview must never share the production database for authenticated operations.
  // Explicitly enable only after configuring an isolated Supabase project in Vercel.
  if (process.env.VERCEL_ENV === 'preview' && (
    process.env.HOMOLOGATION_ISOLATED_DB !== 'true' ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.includes('zxronagrmedqmtworoqv.supabase.co')
  ) && request.nextUrl.pathname !== '/api/health') {
    const message = 'Homologação: configure um projeto Supabase isolado e aplique a migração 003 antes de habilitar o painel.';
    if (request.nextUrl.pathname.startsWith('/api/')) {
      return NextResponse.json({error:message},{status:503,headers:{'Cache-Control':'no-store','Access-Control-Allow-Origin':'*'}});
    }
    return new NextResponse(message,{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
  }
  let response = NextResponse.next({
    request: { headers: request.headers },
  });

  if (request.nextUrl.pathname.startsWith('/api/')) return response;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    return response;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isProtected = pathname === '/' || pathname.startsWith('/painel');

  if (isProtected && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === '/agendar') {
    const {data:profile}=user ? await supabase.from('profiles').select('role,active').eq('id',user.id).maybeSingle() : {data:null};
    if (!user?.email_confirmed_at || profile?.role !== 'customer' || !profile.active) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/cliente/login';
      loginUrl.search = '';
      loginUrl.searchParams.set('next', pathname + request.nextUrl.search);
      const redirect = NextResponse.redirect(loginUrl);
      for(const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
      return redirect;
    }
  }

  return response;
}

export const config = {
  matcher: ['/', '/login', '/painel/:path*', '/agendar', '/cliente/login', '/api/:path*'],
};
