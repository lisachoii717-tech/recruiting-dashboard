-- 채용 대시보드 데이터베이스 구조 (Supabase SQL Editor에서 한 번 실행)
-- 실행한 뒤 맨 아래 예시처럼 allowed_emails에 접속할 계정을 넣어야 데이터가 보입니다.

create extension if not exists pgcrypto;

-- ── 접속 권한 ─────────────────────────────────────────────
-- 화면의 로그인 제한과 별개로, 데이터베이스에서도 등록된 계정만 읽고 쓸 수 있게 합니다.
create table if not exists allowed_emails (
  email text primary key check (email = lower(email))
);

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);

create or replace function handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, lower(new.email)) on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

create or replace function is_admin_role(uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p join public.allowed_emails a on a.email = p.email where p.id = uid
  );
$$;

-- ── 포지션·채널 ───────────────────────────────────────────
create table if not exists positions (
  position_id text primary key,
  position_name text not null,
  department text,
  level text check (level in ('주니어', '미들', '시니어', '경력직', '경력무관')),
  employment_type text default '정규직',
  recruitment_type text default '정기채용' check (recruitment_type in ('정기채용', '상시채용')),
  headcount int,                       -- 상시채용은 null
  open_date date not null,
  close_date date,
  status text not null default '진행중' check (status in ('진행중', '완료', '마감', '보류')),
  is_urgent boolean not null default false,
  notion_url text,
  recruiter_name text,
  interviewer_1st text,
  interviewer_2nd text,
  notes text,
  job_description text,
  created_at timestamptz not null default now()
);

create table if not exists channels (
  channel_id text primary key,         -- 예: CH-WANTED
  channel_name text not null,
  channel_type text,
  created_at timestamptz not null default now()
);

insert into channels (channel_id, channel_name) values
  ('CH-WANTED', 'Wanted'), ('CH-REMEMBER', 'Remember'), ('CH-GROUPBY', 'GroupBy'),
  ('CH-COMPANY', 'Company'), ('CH-DIRECT', 'Direct'), ('CH-REFERRAL', 'Referral'),
  ('CH-COMMUNITY', 'Community'), ('CH-SARAMIN', 'Saramin'), ('CH-JOBKOREA', 'JobKorea'),
  ('CH-JOBPLANET', 'JobPlanet'), ('CH-OTHER', 'Other')
on conflict (channel_id) do nothing;

-- ── 지원자 ────────────────────────────────────────────────
create table if not exists applications (
  application_id text primary key,
  candidate_id bigint,
  candidate_name text,
  candidate_level text,
  position_id text references positions(position_id) on delete set null,
  channel_id text references channels(channel_id) on delete set null,
  applied_at date not null,
  current_stage_key text,              -- 어디까지 통과했는지: APPLIED / DOC_REVIEW / INTERVIEW_1 / INTERVIEW_2 / OFFER / HIRED
  current_stage text,
  application_status text,
  document_pass_inferred boolean default false,
  interview_reached boolean default false,
  interview_completed boolean default false,
  offer_reached boolean default false,
  rejected_at date,
  rejection_reason text,
  desired_salary_manwon text,          -- "협의" 같은 글자도 들어와서 text
  previous_salary_manwon text,
  available_date text,
  hire_date date,
  source_key text,                     -- 플랫폼 파일의 고유 키: 같은 파일을 다시 올려도 중복되지 않게 합니다
  greeting_id text,                    -- 채용관리 시스템(ATS)의 지원자 ID
  last_import_batch_id uuid,
  created_at timestamptz not null default now()
);
create unique index if not exists applications_source_key_uniq on applications (source_key) where source_key is not null;
create unique index if not exists applications_greeting_id_uniq on applications (greeting_id) where greeting_id is not null;

create table if not exists stage_events (
  stage_event_id text primary key,
  application_id text not null references applications(application_id) on delete cascade,
  from_stage_key text,
  from_stage text,
  to_stage_key text,
  to_stage text,
  event_at timestamptz not null
);

-- ── 비용 ──────────────────────────────────────────────────
create table if not exists costs (
  cost_id uuid primary key default gen_random_uuid(),
  position_id text references positions(position_id) on delete set null,
  channel_id text references channels(channel_id) on delete set null,
  cost_type text,
  amount_krw bigint not null,          -- 환불은 마이너스
  cost_date date not null,
  description text,
  hired_name text,
  created_at timestamptz not null default now()
);

-- 매달 나가는 고정 비용은 규칙 한 줄만 저장하고 화면에서 달마다 펼칩니다(lib/data/recurringCosts.js).
create table if not exists recurring_costs (
  recurring_cost_id uuid primary key default gen_random_uuid(),
  cost_type text not null,
  description text,
  position_id text references positions(position_id) on delete set null,
  amount_krw bigint not null check (amount_krw > 0),
  day_of_month int not null check (day_of_month between 1 and 31),
  start_month date not null,
  end_month date,
  created_at timestamptz not null default now()
);

-- ── 입사자 ────────────────────────────────────────────────
create table if not exists employees (
  employee_id text primary key,
  employee_no text,
  application_id text references applications(application_id) on delete set null,
  name text,
  department text,
  role_title text,
  hire_platform text,
  hire_date date,
  exit_date date,
  employment_status text,
  notes text,
  created_at timestamptz not null default now()
);
create unique index if not exists employees_employee_no_uniq on employees (employee_no) where employee_no is not null;

create table if not exists intern_hires (
  intern_id text primary key,
  name text not null,
  department text,
  role text,
  start_date date,
  end_date date
);

-- ── 업로드: 표기 사전, 기록, 되돌리기 ─────────────────────
create table if not exists position_aliases (
  alias_id uuid primary key default gen_random_uuid(),
  position_id text not null references positions(position_id) on delete cascade,
  alias_text text not null,
  normalized_text text generated always as (lower(regexp_replace(alias_text, '[^a-zA-Z0-9가-힣]', '', 'g'))) stored unique,
  created_at timestamptz not null default now()
);

create table if not exists stage_aliases (
  stage_alias_id uuid primary key default gen_random_uuid(),
  source text not null,
  label text not null,
  normalized_label text generated always as (lower(regexp_replace(label, '\s', '', 'g'))) stored,
  result text not null,                -- 예: 'INTERVIEW_1|active'
  created_at timestamptz not null default now(),
  unique (source, normalized_label)
);

create table if not exists import_batches (
  batch_id uuid primary key default gen_random_uuid(),
  sources text[] not null default '{}',
  file_names text[] not null default '{}',
  counts jsonb not null default '{}'::jsonb,
  created_by text,
  created_at timestamptz not null default now(),
  undone_at timestamptz
);

create table if not exists import_changes (
  change_id bigint generated always as identity primary key,
  batch_id uuid not null references import_batches(batch_id) on delete cascade,
  table_name text not null default 'applications',
  application_id text not null,        -- 바뀐 행의 ID (지원자 ID 또는 사번)
  action text not null check (action in ('insert', 'update', 'delete')),
  before jsonb                         -- 되돌리기용: 바뀌기 전 행 전체
);
create index if not exists import_changes_batch_idx on import_changes (batch_id);

-- ── 행 단위 접근 제어(RLS) ────────────────────────────────
-- 모든 표를 잠그고, 허용된 계정에게만 엽니다. allowed_emails와 profiles는 정책이 없어서 화면에서 읽을 수 없습니다.
alter table allowed_emails enable row level security;
alter table profiles enable row level security;

do $$
declare t text;
begin
  foreach t in array array[
    'positions', 'channels', 'applications', 'stage_events', 'costs', 'recurring_costs', 'employees',
    'intern_hires', 'position_aliases', 'stage_aliases', 'import_batches', 'import_changes'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "allowed users only" on %I', t);
    execute format(
      'create policy "allowed users only" on %I for all to authenticated using (is_admin_role(auth.uid())) with check (is_admin_role(auth.uid()))', t);
  end loop;
end $$;

-- 접속할 계정 등록 예시 (소문자로):
--   insert into allowed_emails (email) values ('name@example.com');
