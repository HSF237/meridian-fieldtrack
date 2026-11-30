// Lets the CEO or an admin add a team member with a temporary password.
// No email is sent, so it works without setting up an email provider.
// Deploy with JWT verification ON (the default): supabase functions deploy create-user
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ROLES = ['staff', 'head', 'ceo', 'admin'];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: caller } = await admin.auth.getUser(token);
  if (!caller?.user) return json({ error: 'Please sign in again.' }, 401);

  const { data: me } = await admin.from('profiles').select('role, active').eq('id', caller.user.id).maybeSingle();
  if (!me?.active || !['ceo', 'admin'].includes(me.role)) {
    return json({ error: 'Only the CEO or an admin can add team members.' }, 403);
  }

  const body = (await req.json().catch(() => ({}))) as {
    email?: string;
    full_name?: string;
    password?: string;
    role?: string;
    head_id?: string | null;
    phone?: string | null;
  };
  const email = (body.email ?? '').trim().toLowerCase();
  const fullName = (body.full_name ?? '').trim();
  const password = body.password ?? '';
  const role = body.role ?? 'staff';

  if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: 'Enter a valid email address.' }, 400);
  if (fullName.length < 2) return json({ error: 'Enter their full name.' }, 400);
  if (password.length < 8) return json({ error: 'The temporary password needs at least 8 characters.' }, 400);
  if (!ROLES.includes(role)) return json({ error: 'Unknown role.' }, 400);

  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error || !created.user) {
    const msg = error?.message ?? 'Could not create the account.';
    return json({ error: /already/i.test(msg) ? 'Someone with this email already has an account.' : msg }, 400);
  }

  // The profile row is created by a database trigger; fill in the team details.
  const { error: profileError } = await admin
    .from('profiles')
    .update({ full_name: fullName, role, head_id: body.head_id || null, phone: body.phone?.trim() || null })
    .eq('id', created.user.id);
  if (profileError) return json({ error: profileError.message }, 500);

  return json({ id: created.user.id, email });
});
