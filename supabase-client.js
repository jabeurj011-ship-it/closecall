// CloseCall v3 - Supabase Client, Google OAuth & Realtime Integration
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_CONFIG } from './supabase-config.js';

export const supabase = createClient(
  SUPABASE_CONFIG.url,
  SUPABASE_CONFIG.publishableKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) return null;
  return data?.session ?? null;
}

export async function ensureUserProfile(user) {
  if (!user) return;
  const emailPart = (user.email || 'user').split('@')[0];
  const displayName =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.user_metadata?.display_name ||
    emailPart;
  const cleanHandle = (user.user_metadata?.handle || emailPart)
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 24) || 'user_' + user.id.slice(0, 6);

  await supabase.from('profiles').upsert(
    {
      id: user.id,
      handle: cleanHandle,
      display_name: displayName
    },
    { onConflict: 'id', ignoreDuplicates: true }
  );

  await supabase.from('user_call_policies').upsert(
    {
      user_id: user.id,
      mode: 'request_first',
      temp_open_until: null
    },
    { onConflict: 'user_id', ignoreDuplicates: true }
  );
}

export async function signInWithGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: SUPABASE_CONFIG.siteUrl
    }
  });
  if (error) throw error;
  return data;
}

export async function signUpWithEmail(email, password, displayName, handle) {
  const cleanHandle = (handle || email.split('@')[0])
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 24) || 'user_' + Math.floor(Math.random() * 9999);

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: SUPABASE_CONFIG.siteUrl,
      data: { display_name: displayName || cleanHandle, handle: cleanHandle }
    }
  });
  if (error) throw error;

  if (data?.user) {
    await ensureUserProfile(data.user);
  }
  return data;
}

export async function signInWithEmail(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  if (data?.user) await ensureUserProfile(data.user);
  return data;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function fetchCallPolicy(userId) {
  const { data, error } = await supabase
    .from('user_call_policies')
    .select('mode, temp_open_until, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return null;
  return data;
}

export async function saveCallPolicy(userId, mode, tempOpenUntil = null) {
  const { data, error } = await supabase
    .from('user_call_policies')
    .upsert({
      user_id: userId,
      mode,
      temp_open_until: tempOpenUntil,
      updated_at: new Date().toISOString()
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function uploadFile(bucket, filePath, blob, contentType) {
  const { error } = await supabase.storage
    .from(bucket)
    .upload(filePath, blob, { contentType, upsert: false });
  if (error) throw error;
  const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
  return data.publicUrl;
}

export async function fetchCallRequests(userId) {
  const { data, error } = await supabase
    .from('call_requests')
    .select('*')
    .or(`receiver_id.eq.${userId},requester_id.eq.${userId}`)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) return [];
  return data || [];
}

export function subscribeCallRequests(userId, onEvent) {
  return supabase
    .channel(`call_requests_${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'call_requests',
        filter: `receiver_id=eq.${userId}`
      },
      (payload) => onEvent(payload)
    )
    .subscribe();
}
