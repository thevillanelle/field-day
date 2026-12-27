-- Field Day — game choice, quiet endings, block review, profile choices, rooms

-- ─── Activity and review ─────────────────────────────────────────────────
-- reviewed_at: blocks before this have been looked at by an admin.
-- paused_at: an admin has paused the account, so it can't match or play.
alter table users
  add column last_active_at timestamptz not null default now(),
  add column reviewed_at    timestamptz,
  add column paused_at      timestamptz;
create index blocks_blocked_idx on blocks(blocked_id);

-- ─── Profile choices ─────────────────────────────────────────────────────
-- visibility maps a detail to 'first', 'after' or 'never'. Missing keys use the
-- app's defaults (src/lib/visibility.ts).
alter table profiles
  add column display_name text check (char_length(display_name) between 1 and 40),
  add column visibility   jsonb   not null default '{}',
  add column default_game text,
  add column nearby       boolean not null default false;

-- ─── Choosing a game ─────────────────────────────────────────────────────
-- suggested_game is the game in play. Until it is settled, each player may put
-- forward one other game. The other accepts, or counters with theirs. The
-- suggested game is always there to fall back on.
alter table matches
  add column game_settled  boolean not null default false,
  add column proposed_game text,
  add column proposed_by   uuid references users(id) on delete set null,
  add column picked_by     uuid[] not null default '{}',
-- ─── Quiet endings ───────────────────────────────────────────────────────
  add column left_by     uuid references users(id) on delete set null,
  add column never_again boolean not null default false;

-- Games already under way keep the game they have.
update matches set game_settled = true;

-- When each match really ends. An unfinished game ends 36 hours after a player
-- it is waiting on was last here, even if its own deadline is later.
create view match_deadlines with (security_invoker = true) as
select
  m.id as match_id,
  case when s.status = 'complete' then m.expires_at
  else least(
    m.expires_at,
    case when s.status <> 'player1_done' then greatest(m.created_at, a.last_active_at) + interval '36 hours' end,
    case when s.status <> 'player2_done' then greatest(m.created_at, b.last_active_at) + interval '36 hours' end
  ) end as ends_at
from matches m
join game_sessions s on s.match_id = m.id
join users a on a.id = m.player_1_id
join users b on b.id = m.player_2_id
where m.status = 'active';

-- ─── Event rooms ─────────────────────────────────────────────────────────
-- A room is an event with a code. People in it are only matched with each other.
alter table events add column join_code text unique;
create index registrations_user_idx on registrations(user_id);
create index matches_event_idx on matches(event_id);

revoke all on match_deadlines from anon, authenticated;
grant select on match_deadlines to service_role;
