import { createServerSupabase } from './supabase/server';
import type { Profile, UserPermissions } from './types';

export async function getCurrentMember(): Promise<Profile | null> {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, email, full_name, role, permissions, active')
    .eq('id', user.id)
    .single();

  if (!profile || !profile.active || profile.role === 'customer') return null;
  return profile as Profile;
}

export function hasPermission(
  profile: Profile | null,
  key: keyof UserPermissions
): boolean {
  if (!profile || !profile.active || profile.role === 'customer') return false;
  if (profile.role === 'owner') return true;
  return Boolean(profile.permissions?.[key]);
}
