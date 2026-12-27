-- Field Day — Friends, Biz and Dating
--
-- Field Day has three verticals. `work` was a placeholder for an intra-company
-- tool that never shipped; it becomes `biz`, an open professional vertical.
-- `school` stays in the enum (dropping enum values is not reversible) but
-- nothing in the app offers it.
alter type vertical_type rename value 'work' to 'biz';

-- ─── Biz profile ─────────────────────────────────────────────────────────
-- Headline and industry are shown to a match. Company is only shown once two
-- people are connected, because first name + company identifies someone.
create table biz_profiles (
  user_id    uuid primary key references users(id) on delete cascade,
  headline   text not null check (char_length(headline) between 1 and 80),
  industry   text not null,
  company    text check (char_length(company) <= 80),
  updated_at timestamptz not null default now()
);
alter table biz_profiles enable row level security;

-- ─── Age floor ───────────────────────────────────────────────────────────
-- The app is 18+ everywhere; the original check allowed 13.
alter table profiles drop constraint if exists profiles_age_check;
alter table profiles add constraint profiles_age_check check (age >= 18) not valid;

-- ─── Contact details in notes ────────────────────────────────────────────
-- Notes that look like they share a phone number, email, link or handle are
-- delivered, but flagged for the recipient and for admin review.
alter table field_notes add column flags text[] not null default '{}';
create index field_notes_flagged_idx on field_notes(created_at) where flags <> '{}';

-- ─── Account deletion ────────────────────────────────────────────────────
-- Deleting a user removes everything they made. Reports survive, with the
-- deleted person's id cleared, so safety history is not lost.
alter table matches
  drop constraint matches_player_1_id_fkey,
  drop constraint matches_player_2_id_fkey,
  add constraint matches_player_1_id_fkey foreign key (player_1_id) references users(id) on delete cascade,
  add constraint matches_player_2_id_fkey foreign key (player_2_id) references users(id) on delete cascade;

alter table play_again_signals
  drop constraint play_again_signals_from_user_id_fkey,
  add constraint play_again_signals_from_user_id_fkey foreign key (from_user_id) references users(id) on delete cascade;

alter table field_notes
  drop constraint field_notes_from_user_id_fkey,
  drop constraint field_notes_to_user_id_fkey,
  add constraint field_notes_from_user_id_fkey foreign key (from_user_id) references users(id) on delete cascade,
  add constraint field_notes_to_user_id_fkey foreign key (to_user_id) references users(id) on delete cascade;

alter table connections
  drop constraint connections_user_1_id_fkey,
  drop constraint connections_user_2_id_fkey,
  drop constraint connections_match_id_fkey,
  add constraint connections_user_1_id_fkey foreign key (user_1_id) references users(id) on delete cascade,
  add constraint connections_user_2_id_fkey foreign key (user_2_id) references users(id) on delete cascade,
  add constraint connections_match_id_fkey foreign key (match_id) references matches(id) on delete cascade;

alter table blocks
  drop constraint blocks_blocker_id_fkey,
  drop constraint blocks_blocked_id_fkey,
  add constraint blocks_blocker_id_fkey foreign key (blocker_id) references users(id) on delete cascade,
  add constraint blocks_blocked_id_fkey foreign key (blocked_id) references users(id) on delete cascade;

alter table events
  drop constraint events_created_by_fkey,
  add constraint events_created_by_fkey foreign key (created_by) references users(id) on delete set null;

alter table reports
  alter column reporter_id drop not null,
  alter column reported_user_id drop not null,
  drop constraint reports_reporter_id_fkey,
  drop constraint reports_reported_user_id_fkey,
  drop constraint reports_match_id_fkey,
  add constraint reports_reporter_id_fkey foreign key (reporter_id) references users(id) on delete set null,
  add constraint reports_reported_user_id_fkey foreign key (reported_user_id) references users(id) on delete set null,
  add constraint reports_match_id_fkey foreign key (match_id) references matches(id) on delete set null;

-- ─── Explicit grants ─────────────────────────────────────────────────────
-- Don't rely on a project's default privileges: the server role needs every
-- table, the browser role needs only the public game catalog.
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant select on games, question_decks to anon, authenticated;
