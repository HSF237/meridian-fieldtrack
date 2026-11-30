// Sends Web Push alerts for rows in public.notifications.
// Called by the database (003_jobs.sql) with the x-push-secret header.
// Deploy with JWT verification OFF: supabase functions deploy push-dispatch --no-verify-jwt
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

interface NotificationRow {
  id: number;
  user_id: string;
  title: string;
  body: string;
  url: string;
}

interface SubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('PUSH_SECRET');
  if (!secret || req.headers.get('x-push-secret') !== secret) {
    return new Response('Forbidden', { status: 403 });
  }

  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY');
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!publicKey || !privateKey) {
    return json({ error: 'VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are not set in the edge function secrets.' }, 500);
  }
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com', publicKey, privateKey);

  const payload = (await req.json().catch(() => ({}))) as { id?: number };

  // Claim rows before sending, so the 5-minute retry never sends the same alert twice.
  let claim = supabase
    .from('notifications')
    .update({ pushed_at: new Date().toISOString() })
    .is('pushed_at', null)
    .eq('push', true);
  claim = payload.id
    ? claim.eq('id', payload.id)
    : claim.gte('created_at', new Date(Date.now() - 60 * 60 * 1000).toISOString());
  const { data, error } = await claim.select('id, user_id, title, body, url');
  if (error) return json({ error: error.message }, 500);
  const rows = (data ?? []) as NotificationRow[];
  if (rows.length === 0) return json({ notifications: 0, sent: 0 });

  const userIds = [...new Set(rows.map((r) => r.user_id))];
  const { data: subData, error: subError } = await supabase
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth')
    .in('user_id', userIds);
  if (subError) return json({ error: subError.message }, 500);
  const subs = (subData ?? []) as SubscriptionRow[];

  let sent = 0;
  const gone: string[] = [];
  await Promise.all(
    rows.flatMap((n) =>
      subs
        .filter((s) => s.user_id === n.user_id)
        .map(async (s) => {
          try {
            await webpush.sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              JSON.stringify({ title: n.title, body: n.body, url: n.url, tag: `n${n.id}` }),
              { TTL: 60 * 60 * 12, urgency: 'high' },
            );
            sent++;
          } catch (err) {
            const status = (err as { statusCode?: number }).statusCode;
            // 404/410: the phone unsubscribed or the browser data was cleared.
            if (status === 404 || status === 410) gone.push(s.id);
            else console.error('Push failed', status, (err as Error).message);
          }
        }),
    ),
  );

  if (gone.length) await supabase.from('push_subscriptions').delete().in('id', gone);
  return json({ notifications: rows.length, sent, removed: gone.length });
});
