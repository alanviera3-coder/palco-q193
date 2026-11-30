-- Repertório Palco Q193 — banco da banda
-- Uma linha com o repertório oficial (id = 1). Todos leem; só e-mails da tabela editores publicam.
-- Cada publicação guarda a versão anterior em repertorio_historico (nada se perde).

create table if not exists public.repertorio (
  id             int primary key default 1 check (id = 1),
  dados          jsonb not null,
  versao         int not null default 1,
  atualizado_em  timestamptz not null default now(),
  atualizado_por text
);

create table if not exists public.repertorio_historico (
  id             bigint generated always as identity primary key,
  versao         int not null,
  dados          jsonb not null,
  atualizado_em  timestamptz not null,
  atualizado_por text,
  guardado_em    timestamptz not null default now()
);

create table if not exists public.editores (
  email text primary key
);

-- versão sobe sozinha e a anterior vai para o histórico
create or replace function public.repertorio_nova_versao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.repertorio_historico (versao, dados, atualizado_em, atualizado_por)
  values (old.versao, old.dados, old.atualizado_em, old.atualizado_por);
  new.versao := old.versao + 1;
  new.atualizado_em := now();
  return new;
end $$;

drop trigger if exists trg_repertorio_versao on public.repertorio;
create trigger trg_repertorio_versao before update on public.repertorio
for each row execute function public.repertorio_nova_versao();

create or replace function public.eh_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.editores e where lower(e.email) = lower(auth.jwt() ->> 'email'));
$$;

alter table public.repertorio enable row level security;
alter table public.repertorio_historico enable row level security;
alter table public.editores enable row level security;

drop policy if exists "todos leem" on public.repertorio;
create policy "todos leem" on public.repertorio for select using (true);

drop policy if exists "editores publicam" on public.repertorio;
create policy "editores publicam" on public.repertorio for update using (public.eh_editor()) with check (public.eh_editor());

drop policy if exists "editores criam" on public.repertorio;
create policy "editores criam" on public.repertorio for insert with check (public.eh_editor());

drop policy if exists "editores veem historico" on public.repertorio_historico;
create policy "editores veem historico" on public.repertorio_historico for select using (public.eh_editor());

drop policy if exists "editor ve a si mesmo" on public.editores;
create policy "editor ve a si mesmo" on public.editores for select using (lower(email) = lower(auth.jwt() ->> 'email'));
