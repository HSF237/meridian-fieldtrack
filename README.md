# FieldTrack · Meridian

A phone-first web app for Meridian's construction field team. Staff check in at sites with GPS and a photo, post progress updates (stage, % done, photos, workers, materials, issues), mark new client enquiries as leads, and schedule meetings. While on duty, their live location shows on the CEO's map. The CEO and heads get live alerts and a dashboard. It runs on free plans: Supabase, Vercel and Web Push.

**Live:** https://meridian-fieldtrack.vercel.app (rebuilds on every push to `main`)

**Setup:** follow [docs/SETUP.md](docs/SETUP.md), starting with step 0.

## What is in this first version (phase 1)

- **Sign-in and roles.** Field staff, heads, the CEO and admins each see their own scope, enforced in the database.
- **Check-in.** GPS check-in with a photo, a "within 200 m of the site" check, and duplicate-site detection.
- **Site updates.** Stage (planning → handover), % done, up to 6 photos, workers on site, materials needed and issues. An issue alerts the CEO straight away; each site has a progress timeline.
- **Live map.** Staff tap Start duty; while FieldTrack is open their location is sent about once a minute. The CEO and heads see everyone on a map with last-seen times and today's route. Duty closes itself at 9 pm.
- **Leads.** Contact, interest (hot/warm/cold), programs, value, pipeline stage and a required next step.
- **Live feed and alerts.** Every new lead alerts the staff member's head, and hot leads also alert the CEO. Wins go to the whole team.
- **Meetings.** Invites with accept/decline, reminders the evening before, 1 hour before and 15 minutes before, plus a "How did it go?" prompt afterwards.
- **Daily alerts.** A morning briefing, overdue follow-ups, staff with no visit logged by 1 pm, and a 7 pm summary for the CEO.
- **CEO and head dashboard.** A map of today's check-ins, the pipeline by stage, and a team table.

## Project layout

```
src/
  pages/          one file per screen (CheckIn, LeadForm, Dashboard, …)
  components/     layout, buttons, badges, school search, map
  lib/            Supabase client, formatting, GPS, photo compression, push
  auth/           sign-in state and the signed-in profile
public/           service worker (push alerts), manifest, icons
supabase/
  migrations/     001_schema.sql (tables, access rules, triggers), 002_lock_down_functions.sql,
                  003_jobs.sql (push + timers), 004_log_cleanup.sql (trims the jobs log),
                  005_construction.sql (site updates, live location)
  functions/      push-dispatch (sends alerts), create-user (adds team members)
scripts/          generate-keys.ps1 (push keys), make-icons.ps1 (app icons)
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app at http://localhost:5173 |
| `npm run build` | Builds the site into `dist/` (Vercel runs the type check, then this) |
| `npm run typecheck` | Checks the TypeScript code |

## Android app

`android/` is a Capacitor app that opens the live site, plus a native background service
(`android/app/src/main/java/com/meridian/fieldtrack/`). It shares location about once a minute,
**Monday–Saturday 9 am–6 pm IST**, only inside **Kannur and Kasaragod**, even with the app closed,
the screen locked or after a restart. Screen changes go live with the website; only changes under
`android/` need a new APK.

- **Get the APK:** GitHub → Actions → latest "Android app" run → Artifacts → `Meridian-FieldTrack-APK`.
  Every push that touches `android/` builds a new one.
- **Install:** send the APK to the phone (WhatsApp/Drive), open it, allow "Install unknown apps".
- **First run:** sign in, then follow the checklist on the Today screen: location → "Allow all the time"
  → notifications → alarms → battery "Unrestricted".
- Builds are signed with the shared debug key in `android/app/debug.keystore`, so new builds install
  over old ones. For the Play Store, make a private release key (see `android/keystore.properties.example`).
