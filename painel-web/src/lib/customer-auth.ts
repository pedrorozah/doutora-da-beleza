import { createAdminSupabase, createServerSupabase } from '@/lib/supabase/server';

export async function getVerifiedCustomer(request?: Request) {
  const bearer = request?.headers.get('Authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
  const admin = createAdminSupabase();
  const authClient = bearer ? admin : await createServerSupabase();
  const { data: { user }, error } = bearer
    ? await authClient.auth.getUser(bearer)
    : await authClient.auth.getUser();
  if (error || !user?.email_confirmed_at) return null;
  const { data: profile } = await admin.from('profiles')
    .select('role,active,full_name').eq('id',user.id).maybeSingle();
  if (profile?.role !== 'customer' || !profile.active) return null;
  return { id:user.id, name:profile.full_name || '', email:user.email || '' };
}

export const REVIEW_TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
