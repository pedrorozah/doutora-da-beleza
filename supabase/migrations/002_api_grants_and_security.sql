-- =============================================================================
-- Doutora da Beleza — Permissões explícitas da Data API e hardening de RPC
-- =============================================================================

-- Projetos Supabase com Data API segura por padrão exigem GRANT explícito
grant usage on schema public to anon, authenticated, service_role;

-- service_role: acesso completo server-side (rotas /api/health e /api/public/*)
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

-- authenticated: CRUD controlado pelas políticas RLS (is_active_member / is_owner)
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- anon: apenas leitura nas tabelas com políticas públicas de RLS
grant select on table
  public.procedures,
  public.procedure_photos,
  public.testimonials,
  public.testimonial_photos
to anon;

-- Endurece funções SECURITY DEFINER contra chamadas RPC indevidas
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.is_active_member() from public, anon;
revoke execute on function public.is_owner() from public, anon;
grant execute on function public.is_active_member() to authenticated;
grant execute on function public.is_owner() to authenticated;
