# FieldTrack setup (free plans only)

Allow about an hour the first time. Every service below is used on its free plan. The only optional cost is a custom domain name.

## 0. Fix Node.js first

On 31 Oct 2026, `C:\Program Files\nodejs\node.exe` on this PC looked tampered with: it was an unsigned 522 KB program, and the real Node was hidden as `gnode.exe`. Before running any `npm` command:

1. Run a **Microsoft Defender Offline scan** (Windows Security → Virus & threat protection → Scan options).
2. Uninstall Node.js, delete `C:\Program Files\nodejs`, and install the LTS version from nodejs.org.
3. Check that the new one is genuine. It should say `Valid` and name the OpenJS Foundation:

```bash
powershell -Command "Get-AuthenticodeSignature 'C:\Program Files\nodejs\node.exe' | Format-List Status, SignerCertificate"
```

Steps 1–7 below don't need Node, so you can do them first.

## 1. Create the Supabase project

1. Sign up at supabase.com and click **New project**. Pick the **South Asia (Mumbai)** region and save the database password somewhere safe.
2. Go to **Project Settings → API** and copy the **Project URL** and the **anon public** key.

## 2. Create the database

Go to **SQL Editor → New query**, paste all of `supabase/migrations/001_schema.sql`, and click **Run**. You should see "Success. No rows returned". Then do the same with `002_lock_down_functions.sql`. Run each only once, on a fresh project.

## 3. Lock down sign-in

- **Authentication → Sign In / Providers**: keep **Email** on, and turn **off** "Allow new users to sign up". Only the CEO or an admin creates accounts.
- **Authentication → URL Configuration**: set the Site URL to `http://localhost:5173` for now. You'll change it in step 10.

## 4. Create the CEO account

1. Go to **Authentication → Users → Add user → Create new user**. Enter your email and a password, and tick **Auto Confirm User**.
2. Make that account the CEO in the SQL Editor:

```sql
update public.profiles set role = 'ceo', full_name = 'Your Name' where email = 'you@example.com';
```

## 5. Generate the push-alert keys

From this project folder, run:

```bash
powershell -ExecutionPolicy Bypass -File scripts\generate-keys.ps1
```

This writes `keys.local.txt`, which git ignores. Keep it private. Only the **public** key ever goes into the app.

## 6. Deploy the two edge functions

**Option A: in the dashboard (no Node needed).** Go to **Edge Functions → Deploy a new function → Via editor**:

| Function name | Paste this file | JWT verification |
| --- | --- | --- |
| `push-dispatch` | `supabase/functions/push-dispatch/index.ts` | **Off** (the database calls it with a secret instead) |
| `create-user` | `supabase/functions/create-user/index.ts` | On (the default) |

**Option B: from the command line** (once Node is fixed):

```bash
npx supabase login
```

```bash
npx supabase link --project-ref your-project-ref
```

```bash
npx supabase functions deploy push-dispatch --no-verify-jwt
```

```bash
npx supabase functions deploy create-user
```

Next, go to **Edge Functions → Secrets** and add these four, taking the values from `keys.local.txt`:

| Secret | Value |
| --- | --- |
| `VAPID_PUBLIC_KEY` | from keys.local.txt |
| `VAPID_PRIVATE_KEY` | from keys.local.txt |
| `PUSH_SECRET` | from keys.local.txt |
| `VAPID_SUBJECT` | `mailto:` followed by your email address |

You don't need to add `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY`; Supabase provides them automatically.

## 7. Turn on alerts and timed reminders

1. Go to **Database → Extensions** and turn on **pg_cron** and **pg_net**.
2. In the SQL Editor, store the two values the database needs to trigger push alerts. Use your own project URL and the `PUSH_SECRET` from keys.local.txt:

```sql
select vault.create_secret('https://your-project-ref.supabase.co', 'fieldtrack_project_url');
select vault.create_secret('paste-PUSH_SECRET-here', 'fieldtrack_push_secret');
```

3. Run `supabase/migrations/003_jobs.sql`, then `004_log_cleanup.sql`. The second one stops the jobs' own log from slowly filling the free database.
4. Check that the timed jobs exist. You should see seven rows starting with `fieldtrack-`:

```sql
select jobname, schedule from cron.job order by jobname;
```

## 8. Run the app on this computer

1. Copy `.env.example` to `.env.local`, then fill in `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_VAPID_PUBLIC_KEY`.
2. Install and start the app:

```bash
npm install
```

```bash
npm run dev
```

3. Open http://localhost:5173 and sign in as the CEO.

## 9. Add the team

Go to **Me → Team → Add a team member**. Set each person's role and who they report to. Give them their email and temporary password in person or by phone; they can change the password on their Me page.

## 10. Put it online

The app is live on Vercel at **https://meridian-fieldtrack.vercel.app**, built from the `main` branch of the private GitHub repository HSF237/meridian-fieldtrack, using the Supabase project **meridian-fieldtrack** (ref `ppcpjcxckekvlthcvbqb`, Mumbai). Every push to `main` rebuilds it. `vercel.json` runs the type check before the build, so a type error stops a bad version from going live.

To set it up again from scratch:

1. Push this folder to a **private** GitHub repository.
2. Go to https://vercel.com/new, import the repository, and leave the build settings as they are (`vercel.json` sets them).
3. Click **Deploy**. You don't need to add environment variables: the build reads the public Supabase settings from `.env.production`. If you ever set them under **Settings → Environment Variables** instead, those win over the file.
4. In Supabase, go to **Authentication → URL Configuration**. Set the Site URL to the Vercel address and add `https://meridian-fieldtrack.vercel.app/**` to Redirect URLs.

Vercel's free Hobby plan is for non-commercial use only. Before the whole team relies on it, either upgrade to Vercel Pro or move to Cloudflare Pages, which is free for business use. To move: in the Cloudflare dashboard go to **Workers & Pages → Create → Pages → Connect to Git**, pick the repository, set the build command to `npm run build` and the output folder to `dist`, and deploy. Then update the Supabase Site URL to the new address.

## 11. Set up each phone

- **Android (Chrome):** open the app's link, then use the menu → **Install app**. Open the app, go to **Me → Alerts on this phone**, then tap **Send a test alert**.
- **iPhone (iOS 16.4 or later):** open the link in Safari and tap **Share → Add to Home Screen**. Open FieldTrack from the Home Screen, then go to **Me → Alerts on this phone**.

GPS and the camera only work on `https://` addresses (the live link) or on `localhost` on the computer itself. A phone opening your laptop's IP address over plain `http://` won't get a location.

## 12. Optional: Google sign-in

1. In Google Cloud Console, create an OAuth client of type "Web application". Add `https://your-project-ref.supabase.co/auth/v1/callback` as an authorised redirect URI.
2. In Supabase, go to **Authentication → Providers → Google** and paste the client ID and secret.
3. Set `VITE_GOOGLE_LOGIN=true` in `.env.local` and `.env.production`, then push to `main`.

People still have to be added on the Team page first, with the same email address. A Google account nobody has added can't get in.

## Optional: try it with sample data

To see the screens full before the team starts, run `supabase/sample_data.sql` in the SQL Editor. It adds 12 schools, 12 leads across every stage, today's check-ins, six meetings and four alerts, all owned by the CEO. The phone numbers are fake and the emails end in example.com, so nobody gets called. To take it all out again, run the three `delete` lines at the top of that file.

## Test it end to end

To try this on one computer, open https://meridian-fieldtrack.vercel.app/devices. It shows three phone screens side by side, and each keeps its own sign-in, so one can be the CEO and two can be staff. In-app alerts and pop-ups work on every phone there. Don't turn on phone alerts in those frames: the three share one browser, so only one account can own its push alerts.

1. A staff member checks in at a school on their phone, with a photo, and marks a **Hot** lead. Within seconds the CEO's phone shows "Hot lead: …", and the lead appears in the **Live feed**.
2. Schedule a meeting and invite the CEO. The CEO gets a "Meeting request" alert and taps **Accept**, and the organiser gets an "accepted" alert.
3. Schedule a meeting 70 minutes from now. An "In 1 hour" reminder arrives about 10 minutes later.
4. Move a lead to **Won**. Everyone gets a "Deal won" alert.

If alerts don't arrive, check these:

```sql
-- Did the timed jobs run?
select jobname, status, start_time from cron.job_run_details
join cron.job using (jobid) order by start_time desc limit 10;

-- Did the database reach the push function?
select status_code, content, created from net._http_response order by created desc limit 5;
```

Also look at **Edge Functions → push-dispatch → Logs**.

## Where to change things

| What | Where |
| --- | --- |
| Program list in the lead form | `src/lib/config.ts` (it's a placeholder now) |
| Check-in radius (200 m) | `src/lib/config.ts` and `visits_before_insert` in `001_schema.sql` |
| Time zone for reminders | `public.app_tz()` in `001_schema.sql` |
| Times of the daily alerts | `003_jobs.sql` (written in UTC; India is UTC+5:30) |
| Brand colour | `tailwind.config.js`, `public/manifest.webmanifest`, `scripts/make-icons.ps1` |

## Free-plan limits

- Supabase Free gives 500 MB of database and 1 GB of file storage. Photos are shrunk to about 85 KB, so 1 GB holds roughly 12,000 of them. With 10 staff doing 6–8 check-ins a day, that is about 6–8 months. Before it fills, either delete old photos or move to Supabase Pro (100 GB).
- The timed jobs log every run; `004_log_cleanup.sql` keeps only the last 7 days, so the database stays small for years.
- The free plan has no automatic backups. Supabase Pro adds daily backups.
- A free project pauses after a week with no use. Daily use by the team keeps it awake.
- Not in this first version yet: Telegram alerts, offline mode and nightly backups (phase 2 in the brief).
