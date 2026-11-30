-- FieldTrack · sample data for trying the app
-- Adds 12 schools in Kerala, 12 leads across every stage, today's check-ins, six meetings and four
-- alerts, all owned by the CEO. Phone numbers are fake (+91 00000 …) and emails end in example.com,
-- so a tap on Call or Email reaches nobody. Times are relative to when you run it.
-- Run once: SQL Editor → New query → paste → Run.
--
-- To remove every sample row later, run these three lines. Deleting the schools also removes their
-- leads, check-ins and feed items.
--   delete from public.notifications where url ~ '/(leads|meetings)/[0-9a-f]{8}-5a3e-';
--   delete from public.meetings where id::text like '%-5a3e-4000-8000-%';
--   delete from public.schools where id::text like '%-5a3e-4000-8000-%';

do $$
declare
  d0 constant timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  next_month constant date := (date_trunc('month', now() at time zone 'Asia/Kolkata') + interval '1 month')::date;
  me uuid;
begin
  select id into me from public.profiles where role = 'ceo' and active order by created_at limit 1;
  if me is null then raise exception 'Create the CEO account first (docs/SETUP.md, step 4)'; end if;
  if exists (select 1 from public.schools where id::text like '%-5a3e-4000-8000-%') then
    raise exception 'The sample data is already in. Remove it first (see the top of this file).';
  end if;

  insert into public.schools (id, name, board, students, address, district, phone, lat, lng, created_by) values
    ('a1000000-5a3e-4000-8000-000000000001', 'Greenfield Public School', 'CBSE', 1450, 'Kakkanad', 'Ernakulam', '+91 00000 00101', 10.0159, 76.3419, me),
    ('a1000000-5a3e-4000-8000-000000000002', 'St. Alphonsa Senior Secondary School', 'CBSE', 1800, 'Edappally', 'Ernakulam', '+91 00000 00102', 10.0261, 76.3083, me),
    ('a1000000-5a3e-4000-8000-000000000003', 'Bharathi Vidya Mandir', 'State board', 950, 'Aluva', 'Ernakulam', '+91 00000 00103', 10.1076, 76.3516, me),
    ('a1000000-5a3e-4000-8000-000000000004', 'Marine Drive International School', 'IGCSE / IB', 620, 'Marine Drive', 'Ernakulam', '+91 00000 00104', 9.9816, 76.2756, me),
    ('a1000000-5a3e-4000-8000-000000000005', 'Crescent English Medium School', 'ICSE', 1100, 'Kaloor', 'Ernakulam', '+91 00000 00105', 9.9971, 76.2920, me),
    ('a1000000-5a3e-4000-8000-000000000006', 'Silver Oaks Academy', 'CBSE', 780, 'Vyttila', 'Ernakulam', '+91 00000 00106', 9.9672, 76.3185, me),
    ('a1000000-5a3e-4000-8000-000000000007', 'Hillcrest Residential School', 'CBSE', 900, 'Thrippunithura', 'Ernakulam', '+91 00000 00107', 9.9447, 76.3496, me),
    ('a1000000-5a3e-4000-8000-000000000008', 'Lakeview Public School', 'State board', 540, 'Kumbalangi', 'Ernakulam', '+91 00000 00108', 9.8752, 76.2860, me),
    ('a1000000-5a3e-4000-8000-000000000009', 'Sunrise Central School', 'CBSE', 1250, 'Ayyanthole', 'Thrissur', '+91 00000 00109', 10.5276, 76.2144, me),
    ('a1000000-5a3e-4000-8000-000000000010', 'Malabar Heritage School', 'CBSE', 1600, 'Nadakkavu', 'Kozhikode', '+91 00000 00110', 11.2588, 75.7804, me),
    ('a1000000-5a3e-4000-8000-000000000011', 'Pearl Valley School', 'State board', 700, 'Perumbavoor', 'Ernakulam', '+91 00000 00111', 10.1157, 76.4770, me),
    ('a1000000-5a3e-4000-8000-000000000012', 'Little Flower Convent School', 'ICSE', 1050, 'Angamaly', 'Ernakulam', '+91 00000 00112', 10.1960, 76.3860, me);

  -- The two "won" leads start open and are moved to Won below, so the feed gets its "Deal won" lines.
  insert into public.leads (id, school_id, owner_id, contact_name, contact_role, contact_phone, contact_email,
                            interest, programs, expected_value, expected_month, stage, lost_reason, source,
                            next_step, next_step_at, notes, created_at) values
    ('b1000000-5a3e-4000-8000-000000000001', 'a1000000-5a3e-4000-8000-000000000001', me,
     'Anitha Menon', 'Principal', '+91 00000 00001', 'principal@greenfield.example.com',
     'hot', '{Coding,Robotics}', 480000, next_month, 'negotiation', null, 'cold_visit',
     'Send the revised quote with the lab setup', d0 + interval '1 day 11 hours',
     'Wants the robotics lab running before the March exams.', d0 - interval '18 days' + interval '11 hours'),
    ('b1000000-5a3e-4000-8000-000000000002', 'a1000000-5a3e-4000-8000-000000000002', me,
     'Fr. Joseph Kurian', 'Manager', '+91 00000 00002', 'manager@stalphonsa.example.com',
     'hot', '{"Artificial Intelligence",Coding}', 650000, next_month, 'proposal', null, 'referral',
     'Call about the proposal', now() + interval '90 minutes',
     'Referred by Malabar Heritage. Board meeting decides in two weeks.', d0 - interval '12 days' + interval '10 hours'),
    ('b1000000-5a3e-4000-8000-000000000003', 'a1000000-5a3e-4000-8000-000000000003', me,
     'Lakshmi Nair', 'Principal', '+91 00000 00003', null,
     'warm', '{"STEM lab"}', 220000, next_month, 'met', null, 'event',
     'Demo for the management committee', d0 + interval '1 day 11 hours',
     'Met at the Kochi education expo.', d0 - interval '9 days' + interval '15 hours'),
    ('b1000000-5a3e-4000-8000-000000000004', 'a1000000-5a3e-4000-8000-000000000004', me,
     'Sarah Thomas', 'Vice Principal', '+91 00000 00004', 'vp@marinedrive.example.com',
     'warm', '{Robotics,"Artificial Intelligence"}', 350000, null, 'new', null, 'inbound',
     'Email the brochure and pricing', d0 - interval '1 day' + interval '17 hours',
     null, d0 - interval '3 days' + interval '12 hours'),
    ('b1000000-5a3e-4000-8000-000000000005', 'a1000000-5a3e-4000-8000-000000000005', me,
     'Mohammed Rafi', 'Correspondent', '+91 00000 00005', null,
     'cold', '{Coding}', 120000, null, 'new', null, 'cold_visit',
     'Visit again after the term exams', d0 + interval '14 days 10 hours',
     'Interested, but no budget until the new term.', d0 - interval '6 days' + interval '15 hours'),
    ('b1000000-5a3e-4000-8000-000000000006', 'a1000000-5a3e-4000-8000-000000000006', me,
     'Deepa Varghese', 'Principal', '+91 00000 00006', 'principal@silveroaks.example.com',
     'warm', '{Coding,"Teacher training"}', 280000, null, 'negotiation', null, 'referral',
     'Fix the teacher-training dates', d0 + interval '4 days 10 hours',
     null, d0 - interval '30 days' + interval '11 hours'),
    ('b1000000-5a3e-4000-8000-000000000007', 'a1000000-5a3e-4000-8000-000000000007', me,
     'Rajesh Pillai', 'Chairman', '+91 00000 00007', null,
     'hot', '{Robotics,"STEM lab"}', 390000, next_month, 'new', null, 'cold_visit',
     'Book a demo with the chairman', d0 + interval '1 day 15 hours',
     'Chairman saw the robotics kit and wants it for Class 6 to 9.', now() - interval '2 hours'),
    ('b1000000-5a3e-4000-8000-000000000008', 'a1000000-5a3e-4000-8000-000000000008', me,
     'Suresh Babu', 'Principal', '+91 00000 00008', null,
     'cold', '{Coding}', 90000, null, 'lost', 'Budget', 'cold_visit',
     'Check back next academic year', d0 + interval '150 days 10 hours',
     null, d0 - interval '25 days' + interval '10 hours'),
    ('b1000000-5a3e-4000-8000-000000000009', 'a1000000-5a3e-4000-8000-000000000009', me,
     'Priya Raghavan', 'Principal', '+91 00000 00009', 'principal@sunrise.example.com',
     'warm', '{"Artificial Intelligence"}', 260000, next_month, 'proposal', null, 'event',
     'Follow up on the proposal', d0 - interval '2 days' + interval '12 hours',
     null, d0 - interval '15 days' + interval '11 hours'),
    ('b1000000-5a3e-4000-8000-000000000010', 'a1000000-5a3e-4000-8000-000000000010', me,
     'Abdul Kareem', 'Manager', '+91 00000 00010', 'manager@malabarheritage.example.com',
     'hot', '{Coding,Robotics,"Artificial Intelligence"}', 540000, null, 'negotiation', null, 'referral',
     'Plan the lab installation', d0 + interval '6 days 10 hours',
     'Signed for all three programs.', d0 - interval '40 days' + interval '10 hours'),
    ('b1000000-5a3e-4000-8000-000000000011', 'a1000000-5a3e-4000-8000-000000000011', me,
     'Bindu Joseph', 'Principal', '+91 00000 00011', null,
     'warm', '{"Teacher training"}', 75000, null, 'met', null, 'cold_visit',
     'Send the training plan', d0 + interval '5 days 10 hours',
     null, d0 - interval '8 days' + interval '14 hours'),
    ('b1000000-5a3e-4000-8000-000000000012', 'a1000000-5a3e-4000-8000-000000000012', me,
     'Sr. Mary Francis', 'Principal', '+91 00000 00012', null,
     'cold', '{Coding}', 150000, null, 'new', null, 'cold_visit',
     'Share the coding syllabus', d0 + interval '3 days 11 hours',
     null, now() - interval '35 minutes');

  update public.leads set stage = 'won'
   where id in ('b1000000-5a3e-4000-8000-000000000006', 'b1000000-5a3e-4000-8000-000000000010');

  -- Four check-ins today (one far from the school) and one earlier visit to each other school.
  insert into public.visits (id, staff_id, school_id, lat, lng, accuracy_m, note, created_at) values
    ('c1000000-5a3e-4000-8000-000000000001', me, 'a1000000-5a3e-4000-8000-000000000001', 10.0162, 76.3421, 12, 'Met the principal in her office.', now() - interval '4 hours 40 minutes'),
    ('c1000000-5a3e-4000-8000-000000000002', me, 'a1000000-5a3e-4000-8000-000000000002', 10.0265, 76.3080, 15, 'Left the proposal with the manager.', now() - interval '3 hours 20 minutes'),
    ('c1000000-5a3e-4000-8000-000000000003', me, 'a1000000-5a3e-4000-8000-000000000007', 9.9449, 76.3499, 10, 'Showed the robotics kit.', now() - interval '2 hours 10 minutes'),
    ('c1000000-5a3e-4000-8000-000000000004', me, 'a1000000-5a3e-4000-8000-000000000012', 10.2000, 76.3862, 25, 'Checked in from the bus stop; the gate was closed.', now() - interval '50 minutes'),
    ('c1000000-5a3e-4000-8000-000000000005', me, 'a1000000-5a3e-4000-8000-000000000003', 10.1078, 76.3514, 14, null, d0 - interval '9 days' + interval '15 hours'),
    ('c1000000-5a3e-4000-8000-000000000006', me, 'a1000000-5a3e-4000-8000-000000000004', 9.9818, 76.2759, 11, null, d0 - interval '3 days' + interval '12 hours'),
    ('c1000000-5a3e-4000-8000-000000000007', me, 'a1000000-5a3e-4000-8000-000000000005', 9.9973, 76.2918, 18, null, d0 - interval '6 days' + interval '15 hours'),
    ('c1000000-5a3e-4000-8000-000000000008', me, 'a1000000-5a3e-4000-8000-000000000006', 9.9670, 76.3188, 9, null, d0 - interval '30 days' + interval '11 hours'),
    ('c1000000-5a3e-4000-8000-000000000009', me, 'a1000000-5a3e-4000-8000-000000000008', 9.8754, 76.2862, 20, null, d0 - interval '25 days' + interval '10 hours'),
    ('c1000000-5a3e-4000-8000-000000000010', me, 'a1000000-5a3e-4000-8000-000000000009', 10.5279, 76.2141, 13, null, d0 - interval '15 days' + interval '11 hours'),
    ('c1000000-5a3e-4000-8000-000000000011', me, 'a1000000-5a3e-4000-8000-000000000010', 11.2590, 75.7807, 16, null, d0 - interval '40 days' + interval '10 hours'),
    ('c1000000-5a3e-4000-8000-000000000012', me, 'a1000000-5a3e-4000-8000-000000000011', 10.1159, 76.4768, 12, null, d0 - interval '8 days' + interval '14 hours');

  insert into public.meetings (id, owner_id, lead_id, school_id, type, title, starts_at, duration_min, location, notes, created_at) values
    ('d1000000-5a3e-4000-8000-000000000001', me, 'b1000000-5a3e-4000-8000-000000000002', 'a1000000-5a3e-4000-8000-000000000002',
     'demo', 'AI and coding demo at St. Alphonsa', date_trunc('hour', now()) + interval '150 minutes', 60,
     'St. Alphonsa Senior Secondary School, Edappally', 'Bring the AI kit and two laptops.', d0 - interval '2 days' + interval '16 hours'),
    ('d1000000-5a3e-4000-8000-000000000002', me, 'b1000000-5a3e-4000-8000-000000000001', 'a1000000-5a3e-4000-8000-000000000001',
     'principal', 'Principal meeting at Greenfield', date_trunc('hour', now()) - interval '3 hours', 45,
     'Greenfield Public School, Kakkanad', null, d0 - interval '5 days' + interval '12 hours'),
    ('d1000000-5a3e-4000-8000-000000000003', me, 'b1000000-5a3e-4000-8000-000000000003', 'a1000000-5a3e-4000-8000-000000000003',
     'management', 'Management demo at Bharathi Vidya Mandir', d0 + interval '1 day 11 hours', 90,
     'Bharathi Vidya Mandir, Aluva', 'The whole committee will be there.', d0 - interval '1 day' + interval '10 hours'),
    ('d1000000-5a3e-4000-8000-000000000004', me, 'b1000000-5a3e-4000-8000-000000000009', 'a1000000-5a3e-4000-8000-000000000009',
     'follow_up_call', 'Follow-up call with Sunrise Central', d0 + interval '2 days 12 hours', 20,
     'Phone call', null, d0 - interval '1 day' + interval '18 hours'),
    ('d1000000-5a3e-4000-8000-000000000005', me, 'b1000000-5a3e-4000-8000-000000000006', 'a1000000-5a3e-4000-8000-000000000006',
     'other', 'Teacher-training kickoff at Silver Oaks', d0 + interval '4 days 10 hours', 120,
     'Silver Oaks Academy, Vyttila', null, d0 + interval '9 hours'),
    ('d1000000-5a3e-4000-8000-000000000006', me, 'b1000000-5a3e-4000-8000-000000000010', 'a1000000-5a3e-4000-8000-000000000010',
     'signing', 'Contract signing at Malabar Heritage', d0 - interval '1 day' + interval '15 hours', 60,
     'Malabar Heritage School, Nadakkavu', null, d0 - interval '7 days' + interval '11 hours');

  update public.meetings set status = 'done',
         outcome = 'Liked the robotics kit. Wants a revised quote that includes the lab setup.'
   where id = 'd1000000-5a3e-4000-8000-000000000002';
  update public.meetings set status = 'done',
         outcome = 'Signed for Coding, Robotics and AI. Installation starts next week.'
   where id = 'd1000000-5a3e-4000-8000-000000000006';

  -- Alerts are in-app only (push = false), so no phone buzzes for sample data.
  insert into public.notifications (user_id, title, body, url, push, read_at, created_at) values
    (me, 'Hot lead: Hillcrest Residential School', 'Next: book a demo with the chairman',
     '/leads/b1000000-5a3e-4000-8000-000000000007', false, null, now() - interval '2 hours'),
    (me, 'Deal won: Malabar Heritage School', 'Coding, Robotics and AI · ₹5,40,000',
     '/leads/b1000000-5a3e-4000-8000-000000000010', false, null, now() - interval '5 hours'),
    (me, 'Follow-up overdue: Marine Drive International School', 'Email the brochure and pricing · was due yesterday',
     '/leads/b1000000-5a3e-4000-8000-000000000004', false, now() - interval '1 hour', d0 + interval '9 hours'),
    (me, 'Deal won: Silver Oaks Academy', 'Coding and teacher training · ₹2,80,000',
     '/leads/b1000000-5a3e-4000-8000-000000000006', false, now() - interval '1 hour', now() - interval '3 hours');

  -- The triggers stamp everything "now"; spread the history out so the feed and lead pages read naturally.
  alter table public.leads disable trigger leads_before;
  alter table public.leads disable trigger leads_after_update;
  update public.leads set won_at = now() - interval '5 hours' where id = 'b1000000-5a3e-4000-8000-000000000010';
  update public.leads set won_at = now() - interval '3 hours' where id = 'b1000000-5a3e-4000-8000-000000000006';
  update public.leads l
     set last_activity_at = greatest(l.created_at, coalesce(l.won_at, l.created_at),
                                     coalesce((select max(v.created_at) from public.visits v where v.school_id = l.school_id), l.created_at)),
         updated_at = greatest(l.created_at, coalesce(l.won_at, l.created_at))
   where l.id::text like '%-5a3e-4000-8000-%';
  alter table public.leads enable trigger leads_before;
  alter table public.leads enable trigger leads_after_update;

  update public.activity a set created_at = l.created_at
    from public.leads l
   where a.lead_id = l.id and a.kind = 'lead_created' and l.id::text like '%-5a3e-4000-8000-%';
  update public.activity a set created_at = l.won_at
    from public.leads l
   where a.lead_id = l.id and a.kind = 'deal_won' and l.id::text like '%-5a3e-4000-8000-%';
  update public.activity a set created_at = v.created_at
    from public.visits v
   where a.kind = 'check_in' and a.data ->> 'visit_id' = v.id::text and v.id::text like '%-5a3e-4000-8000-%';
  update public.activity a set created_at = m.created_at
    from public.meetings m
   where a.meeting_id = m.id and a.kind = 'meeting_scheduled' and m.id::text like '%-5a3e-4000-8000-%';
  update public.activity a set created_at = m.starts_at + make_interval(mins => m.duration_min)
    from public.meetings m
   where a.meeting_id = m.id and a.kind = 'meeting_outcome' and m.id::text like '%-5a3e-4000-8000-%';
end $$;
