export default function SetupNeeded() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold">FieldTrack needs its Supabase keys</h1>
        <p className="mt-2 text-sm text-slate-600">
          Copy <code className="rounded bg-slate-100 px-1">.env.example</code> to{' '}
          <code className="rounded bg-slate-100 px-1">.env.local</code>, fill in your Supabase project URL and anon key,
          then restart <code className="rounded bg-slate-100 px-1">npm run dev</code>.
        </p>
        <p className="mt-2 text-sm text-slate-600">
          The full steps are in <code className="rounded bg-slate-100 px-1">docs/SETUP.md</code>.
        </p>
      </div>
    </div>
  );
}
