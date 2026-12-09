-- きの伝質問箱 専用テーブル版セットアップSQL
-- 既存の questions / answerer_accounts 等には触れず、kb_ 接頭辞の専用テーブルを作成します。
-- CHANGE-THIS-CODE は実行前に必ず自分専用の秘密コードへ変更してください。
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.kb_questions (
  id bigint generated always as identity primary key,
  asker_name text not null check (char_length(asker_name) between 1 and 24),
  category text,
  tags text[] not null default '{}',
  question_text text not null check (char_length(question_text) between 1 and 1500),
  image_url text,
  answer_text text,
  answer_image_url text,
  created_at timestamptz not null default now(),
  answered_at timestamptz
);

create table if not exists public.kb_answerer_accounts (
  id bigint generated always as identity primary key,
  username text unique not null,
  secret_hash text not null,
  enabled boolean not null default true
);

create table if not exists public.kb_answerer_sessions (
  token_hash text primary key,
  answerer_id bigint not null references public.kb_answerer_accounts(id) on delete cascade,
  expires_at timestamptz not null
);

alter table public.kb_questions enable row level security;
alter table public.kb_answerer_accounts enable row level security;
alter table public.kb_answerer_sessions enable row level security;

 drop policy if exists kb_anyone_submit_questions on public.kb_questions;
create policy kb_anyone_submit_questions on public.kb_questions
for insert to anon, authenticated with check (
  char_length(asker_name) between 1 and 24
  and char_length(question_text) between 1 and 1500
);

revoke all on public.kb_questions from anon, authenticated;
grant insert (asker_name, category, tags, question_text, image_url) on public.kb_questions to anon, authenticated;
grant usage, select on sequence public.kb_questions_id_seq to anon, authenticated;

create or replace view public.kb_public_questions as
select id, asker_name, category, tags, question_text, image_url,
       answer_text, answer_image_url, created_at, answered_at
from public.kb_questions
where answer_text is not null;
grant select on public.kb_public_questions to anon, authenticated;

-- 初期回答者。秘密コードはハッシュ化して保存します。
insert into public.kb_answerer_accounts(username, secret_hash)
values ('管理者', encode(extensions.digest('CHANGE-THIS-CODE', 'sha256'), 'hex'))
on conflict (username) do nothing;

create or replace function public.kb_staff_login(p_username text, p_secret_code text)
returns json language plpgsql security definer
set search_path = public, extensions
as $$
declare v_id bigint; v_token text;
begin
  select id into v_id from public.kb_answerer_accounts
  where username = p_username
    and secret_hash = encode(extensions.digest(p_secret_code, 'sha256'), 'hex')
    and enabled = true;
  if v_id is null then return json_build_object('ok', false); end if;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.kb_answerer_sessions(token_hash, answerer_id, expires_at)
  values (encode(extensions.digest(v_token, 'sha256'), 'hex'), v_id, now() + interval '12 hours');
  return json_build_object('ok', true, 'token', v_token);
end; $$;

create or replace function public.kb_staff_get_questions(p_token text)
returns setof json language plpgsql security definer
set search_path = public, extensions
as $$
declare v_id bigint;
begin
  select answerer_id into v_id from public.kb_answerer_sessions
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and expires_at > now();
  if v_id is null then raise exception 'ログイン期限が切れました'; end if;
  return query
    select json_build_object('id',q.id,'asker_name',q.asker_name,'category',q.category,
      'tags',q.tags,'question_text',q.question_text,'image_url',q.image_url,'created_at',q.created_at)
    from public.kb_questions q where q.answer_text is null order by q.created_at asc;
end; $$;

create or replace function public.kb_staff_answer_question(
  p_token text, p_question_id bigint, p_answer_text text, p_answer_image_url text
) returns boolean language plpgsql security definer
set search_path = public, extensions
as $$
declare v_id bigint;
begin
  select answerer_id into v_id from public.kb_answerer_sessions
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and expires_at > now();
  if v_id is null then raise exception 'ログイン期限が切れました'; end if;
  if nullif(trim(p_answer_text), '') is null and p_answer_image_url is null then
    raise exception '回答文か写真を入力してください';
  end if;
  update public.kb_questions set
    answer_text = coalesce(nullif(trim(p_answer_text), ''), '（写真で回答）'),
    answer_image_url = p_answer_image_url,
    answered_at = now()
  where id = p_question_id and answer_text is null;
  if not found then raise exception '質問が見つからないか、すでに回答済みです'; end if;
  return true;
end; $$;

revoke all on function public.kb_staff_login(text,text) from public;
revoke all on function public.kb_staff_get_questions(text) from public;
revoke all on function public.kb_staff_answer_question(text,bigint,text,text) from public;
grant execute on function public.kb_staff_login(text,text) to anon, authenticated;
grant execute on function public.kb_staff_get_questions(text) to anon, authenticated;
grant execute on function public.kb_staff_answer_question(text,bigint,text,text) to anon, authenticated;

-- 質問・回答画像用ストレージ（最大5MB）
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('question-images','question-images',true,5242880,
  array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public=true, file_size_limit=5242880,
  allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists kb_public_image_uploads on storage.objects;
create policy kb_public_image_uploads on storage.objects
for insert to anon, authenticated with check (bucket_id = 'question-images');
drop policy if exists kb_public_image_reads on storage.objects;
create policy kb_public_image_reads on storage.objects
for select to anon, authenticated using (bucket_id = 'question-images');

-- 回答者を追加する場合は、SQL Editorで次の形式を実行してください。
-- insert into public.kb_answerer_accounts(username, secret_hash)
-- values ('回答担当2', encode(extensions.digest('新しい秘密コード', 'sha256'), 'hex'));
