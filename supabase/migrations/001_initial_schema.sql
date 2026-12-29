-- =============================================================================
-- Doutora da Beleza — Migração Inicial (PostgreSQL / Supabase)
-- Execute este arquivo no SQL Editor do painel do Supabase (1 clique em "Run").
-- =============================================================================

-- 1. Perfis de Acesso (Dona + Funcionárias com permissões granulares)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  role text not null default 'staff' check (role in ('owner', 'staff')),
  permissions jsonb not null default '{
    "agenda": true,
    "clients": true,
    "procedures": false,
    "finance": false,
    "packages": true,
    "crm": true,
    "testimonials": false,
    "settings": false,
    "team": false
  }'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Primeiro usuário cadastrado vira automaticamente 'owner' (dona com acesso total)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  has_owner boolean;
  assigned_role text;
  assigned_permissions jsonb;
begin
  select exists(select 1 from public.profiles where role = 'owner') into has_owner;
  if not has_owner then
    assigned_role := 'owner';
    assigned_permissions := '{
      "agenda": true,
      "clients": true,
      "procedures": true,
      "finance": true,
      "packages": true,
      "crm": true,
      "testimonials": true,
      "settings": true,
      "team": true
    }'::jsonb;
  else
    assigned_role := 'staff';
    assigned_permissions := '{
      "agenda": true,
      "clients": true,
      "procedures": false,
      "finance": false,
      "packages": true,
      "crm": true,
      "testimonials": false,
      "settings": false,
      "team": false
    }'::jsonb;
  end if;

  insert into public.profiles (id, email, full_name, role, permissions)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, ''), '@', 1)),
    assigned_role,
    assigned_permissions
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Funções auxiliares para RLS
create or replace function public.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists(
    select 1 from public.profiles
    where id = auth.uid() and active = true
  );
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists(
    select 1 from public.profiles
    where id = auth.uid() and role = 'owner' and active = true
  );
$$;

-- 2. Configurações da Clínica (registro único id = 1)
create table if not exists public.settings (
  id integer primary key check (id = 1),
  value jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.settings (id, value)
values (
  1,
  '{
    "days": [0, 1, 2, 3, 4, 5],
    "start": "09:00",
    "end": "18:00",
    "break_start": "12:00",
    "break_end": "13:00",
    "day_schedules": {},
    "profile": {
      "name": "Doutora da Beleza",
      "tagline": "Estética avançada com cuidado individualizado",
      "phone": "",
      "instagram": "",
      "address": "",
      "street": "",
      "number": "",
      "neighborhood": "",
      "city": "",
      "state": "",
      "postal_code": "",
      "maps_url": ""
    },
    "banner": {
      "active": false,
      "message": "",
      "type": "info"
    },
    "pix": {
      "key": "",
      "type": "telefone",
      "receiver": "",
      "bank": "",
      "instructions": ""
    },
    "card_fees": {
      "debit_bps": 0,
      "credit_bps": 0,
      "installment_bps": 0,
      "fixed_fee": 0,
      "max_installments": 12
    },
    "wpp_templates": {
      "confirm_appt": "Olá {cliente}! Passando para confirmar seu atendimento de {procedimento} em {data} às {horario} na {clinica}.",
      "cancel_appt": "Olá {cliente}! Seu atendimento de {procedimento} em {data} às {horario} foi cancelado. Se quiser reagendar, é só nos avisar!",
      "completed_appt": "Olá {cliente}! Obrigada pelo atendimento de {procedimento} na {clinica}. Conte sempre conosco!",
      "crm_return": "Olá {cliente}! Já faz {dias_retorno} dias desde seu último atendimento de {procedimento}. Vamos agendar sua manutenção?",
      "crm_birthday": "Parabéns, {cliente}! Desejamos um novo ciclo maravilhoso. A {clinica} preparou um carinho especial para você neste mês!",
      "public_confirmation": "Olá! Acabei de solicitar um agendamento de {procedimento} para {data} às {horario} ({valor})."
    }
  }'::jsonb
)
on conflict (id) do nothing;

-- 3. Clientes
create table if not exists public.clients (
  id bigserial primary key,
  name text not null,
  phone text not null,
  notes text not null default '',
  birth_date text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_clients_phone on public.clients(phone);

-- 4. Procedimentos & Fotos
create table if not exists public.procedures (
  id bigserial primary key,
  name text not null,
  description text not null default '',
  duration integer not null check (duration > 0),
  price integer not null default 0 check (price >= 0),
  promo_price integer not null default 0 check (promo_price >= 0),
  is_featured boolean not null default false,
  active boolean not null default true,
  return_days integer not null default 0 check (return_days >= 0),
  deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.procedure_photos (
  id bigserial primary key,
  procedure_id bigint not null references public.procedures(id) on delete cascade,
  name text not null default '',
  mime text not null default 'image/jpeg',
  storage_path text not null,
  public_url text not null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_procedure_photos_proc on public.procedure_photos(procedure_id, position);

-- 5. Atendimentos / Agenda
create table if not exists public.appointments (
  id bigserial primary key,
  client_id bigint not null references public.clients(id),
  procedure_id bigint not null references public.procedures(id),
  procedure_name text not null,
  procedure_ids jsonb not null default '[]'::jsonb,
  start_at text not null, -- YYYY-MM-DDTHH:MM
  end_at text not null,   -- YYYY-MM-DDTHH:MM
  duration integer not null check (duration > 0),
  price integer not null default 0 check (price >= 0),
  status text not null default 'agendado' check (status in ('agendado', 'concluido', 'cancelado')),
  received integer not null default 0 check (received >= 0),
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_appointments_time on public.appointments(start_at, end_at);
create index if not exists idx_appointments_client on public.appointments(client_id);

-- 6. Bloqueios de Horário
create table if not exists public.blocks (
  id bigserial primary key,
  start_at text not null, -- YYYY-MM-DDTHH:MM
  end_at text not null,   -- YYYY-MM-DDTHH:MM
  reason text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_blocks_time on public.blocks(start_at, end_at);

-- 7. Pagamentos / Lançamentos Financeiros
create table if not exists public.payments (
  id bigserial primary key,
  appointment_id bigint references public.appointments(id) on delete set null,
  client_id bigint not null references public.clients(id),
  amount integer not null check (amount >= 0),
  fee_amount integer not null default 0 check (fee_amount >= 0),
  method text not null check (method in ('pix', 'credito', 'debito', 'dinheiro', 'outro')),
  installments integer not null default 1 check (installments >= 1),
  paid_at text not null,
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_payments_paid_at on public.payments(paid_at);

-- 8. Despesas
create table if not exists public.expenses (
  id bigserial primary key,
  description text not null,
  category text not null default 'Outros',
  amount integer not null check (amount >= 0),
  due_date text not null,
  paid_at text not null default '',
  created_at timestamptz not null default now()
);

-- 9. Pacotes & Pacotes de Clientes
create table if not exists public.packages (
  id bigserial primary key,
  name text not null,
  total_sessions integer not null check (total_sessions > 0),
  price integer not null default 0 check (price >= 0),
  procedure_id bigint references public.procedures(id) on delete set null,
  notes text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.client_packages (
  id bigserial primary key,
  client_id bigint not null references public.clients(id),
  package_id bigint not null references public.packages(id),
  total_sessions integer not null check (total_sessions > 0),
  used_sessions integer not null default 0 check (used_sessions >= 0),
  paid integer not null default 0 check (paid >= 0),
  purchased_at text not null,
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- 10. Depoimentos & Fotos Antes/Depois
create table if not exists public.testimonials (
  id bigserial primary key,
  client_name text not null,
  rating integer not null check (rating >= 1 and rating <= 5),
  procedure_name text not null default '',
  comment text not null,
  avatar_url text not null default '',
  approved boolean not null default false,
  photo_consent_at text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.testimonial_photos (
  id bigserial primary key,
  testimonial_id bigint not null references public.testimonials(id) on delete cascade,
  stage text not null check (stage in ('before', 'after')),
  mime text not null default 'image/jpeg',
  storage_path text not null,
  public_url text not null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_testimonial_photos_tid on public.testimonial_photos(testimonial_id, position);

-- =============================================================================
-- Row Level Security (RLS)
-- =============================================================================
alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.clients enable row level security;
alter table public.procedures enable row level security;
alter table public.procedure_photos enable row level security;
alter table public.appointments enable row level security;
alter table public.blocks enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.packages enable row level security;
alter table public.client_packages enable row level security;
alter table public.testimonials enable row level security;
alter table public.testimonial_photos enable row level security;

-- Profiles: usuário lê o próprio perfil; dona gerencia toda a equipe
drop policy if exists "profiles_select_self_or_owner" on public.profiles;
create policy "profiles_select_self_or_owner" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_owner());

drop policy if exists "profiles_update_owner" on public.profiles;
create policy "profiles_update_owner" on public.profiles
  for update to authenticated
  using (public.is_owner())
  with check (public.is_owner());

-- Settings: equipe ativa lê; somente dona edita
drop policy if exists "settings_select_members" on public.settings;
create policy "settings_select_members" on public.settings
  for select to authenticated
  using (public.is_active_member());

drop policy if exists "settings_write_owner" on public.settings;
create policy "settings_write_owner" on public.settings
  for all to authenticated
  using (public.is_owner())
  with check (public.is_owner());

-- Procedimentos e fotos: leitura pública para ativos; equipe gerencia (API valida permissão fina)
drop policy if exists "procedures_select_public" on public.procedures;
create policy "procedures_select_public" on public.procedures
  for select to anon
  using (active = true and deleted = false);

drop policy if exists "procedures_all_members" on public.procedures;
create policy "procedures_all_members" on public.procedures
  for all to authenticated
  using (public.is_active_member())
  with check (public.is_active_member());

drop policy if exists "procedure_photos_select_public" on public.procedure_photos;
create policy "procedure_photos_select_public" on public.procedure_photos
  for select to anon
  using (
    exists (
      select 1 from public.procedures p
      where p.id = procedure_id and p.active = true and p.deleted = false
    )
  );

drop policy if exists "procedure_photos_all_members" on public.procedure_photos;
create policy "procedure_photos_all_members" on public.procedure_photos
  for all to authenticated
  using (public.is_active_member())
  with check (public.is_active_member());

-- Demais tabelas operacionais: restritas a membros ativos autenticados
drop policy if exists "clients_all_members" on public.clients;
create policy "clients_all_members" on public.clients
  for all to authenticated
  using (public.is_active_member())
  with check (public.is_active_member());

drop policy if exists "appointments_all_members" on public.appointments;
create policy "appointments_all_members" on public.appointments
  for all to authenticated
  using (public.is_active_member())
  with check (public.is_active_member());

drop policy if exists "blocks_all_members" on public.blocks;
create policy "blocks_all_members" on public.blocks
  for all to authenticated
  using (public.is_active_member())
  with check (public.is_active_member());

drop policy if exists "payments_all_members" on public.payments;
create policy "payments_all_members" on public.payments
  for all to authenticated
  using (public.is_active_member())
  with check (public.is_active_member());

drop policy if exists "expenses_all_members" on public.expenses;
create policy "expenses_all_members" on public.expenses
  for all to authenticated
  using (public.is_active_member())
  with check (public.is_active_member());

drop policy if exists "packages_all_members" on public.packages;
create policy "packages_all_members" on public.packages
  for all to authenticated
  using (public.is_active_member())
  with check (public.is_active_member());

drop policy if exists "client_packages_all_members" on public.client_packages;
create policy "client_packages_all_members" on public.client_packages
  for all to authenticated
  using (public.is_active_member())
  with check (public.is_active_member());

-- Depoimentos: públicos aprovados podem ser lidos; equipe gerencia todos
drop policy if exists "testimonials_select_public" on public.testimonials;
create policy "testimonials_select_public" on public.testimonials
  for select to anon
  using (approved = true);

drop policy if exists "testimonials_all_members" on public.testimonials;
create policy "testimonials_all_members" on public.testimonials
  for all to authenticated
  using (public.is_active_member())
  with check (public.is_active_member());

drop policy if exists "testimonial_photos_select_public" on public.testimonial_photos;
create policy "testimonial_photos_select_public" on public.testimonial_photos
  for select to anon
  using (
    exists (
      select 1 from public.testimonials t
      where t.id = testimonial_id and t.approved = true
    )
  );

drop policy if exists "testimonial_photos_all_members" on public.testimonial_photos;
create policy "testimonial_photos_all_members" on public.testimonial_photos
  for all to authenticated
  using (public.is_active_member())
  with check (public.is_active_member());

-- =============================================================================
-- Storage Bucket para fotos de procedimentos e depoimentos
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'clinic-media',
  'clinic-media',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists "clinic_media_public_read" on storage.objects;
create policy "clinic_media_public_read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'clinic-media');

drop policy if exists "clinic_media_member_write" on storage.objects;
create policy "clinic_media_member_write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'clinic-media' and public.is_active_member());

drop policy if exists "clinic_media_member_delete" on storage.objects;
create policy "clinic_media_member_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'clinic-media' and public.is_active_member());
