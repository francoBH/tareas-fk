-- PIPELINE DE CONTENIDO (20-dic-2026): tandas de contenido que pasan por
-- Idea → En producción → Listo para subir → Programado → Subido.
-- La app NO sube nada a redes: solo lleva el estado de cada tanda.
-- · etiqueta: el formato o la cuenta (Reels Marcos, Carruseles, YouTube…).
-- · cantidad: cuántas piezas son.
-- · pasos: cuándo entró a cada etapa, {"idea": "2026-12-20T…", …}.
create table if not exists public.tandas (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null check (char_length(nombre) between 1 and 120),
  etiqueta    text check (etiqueta is null or char_length(etiqueta) <= 40),
  cantidad    int not null default 1 check (cantidad between 1 and 2000),
  estado      text not null default 'idea' check (estado in ('idea','produccion','listo','programado','subido')),
  resp        text[] not null default '{}',
  fecha       date,                                   -- para cuándo (o día programado / subido)
  link        text check (link is null or char_length(link) <= 500),  -- carpeta de Drive u otro link
  notas       text not null default '' check (char_length(notas) <= 2000),
  orden       double precision not null default 0,    -- orden dentro de su columna
  pasos       jsonb not null default '{}'::jsonb,
  archivada   boolean not null default false,
  creado_por  text,
  creado      timestamptz not null default now(),
  actualizada timestamptz not null default now()
);
create index if not exists tandas_estado_idx on public.tandas (estado, orden);
alter table public.tandas enable row level security;
drop policy if exists tandas_todo on public.tandas;
create policy tandas_todo on public.tandas for all to authenticated using (public.mi_clave() is not null) with check (public.mi_clave() is not null);
revoke all on public.tandas from anon;
alter publication supabase_realtime add table public.tandas;
