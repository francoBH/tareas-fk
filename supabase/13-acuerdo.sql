-- ACUERDO DE TRABAJO (5-dic-2026): lo medible del «MR Playbook | Asistencia Ejecutiva» llevado a la app.
-- · tareas.es_pago → el KPI 5 (pagos en fecha) sabe qué tareas son pagos o vencimientos.
-- · registro → errores de datos (KPI 4) y dinero ahorrado o recuperado (KPI 7), con su comprobante.
alter table public.tareas add column if not exists es_pago boolean not null default false;

create table if not exists public.registro (
  id          uuid primary key default gen_random_uuid(),
  tipo        text not null check (tipo in ('error','ahorro')),
  persona     text,                               -- de quién es (la asistente, por defecto)
  fecha       date not null default current_date,
  tarea_id    uuid references public.tareas(id) on delete set null,
  texto       text not null check (char_length(texto) between 1 and 1000),  -- error: qué dato salió mal · ahorro: cómo se consiguió
  cambio      text,                               -- error: qué se cambió en el sistema para que no vuelva
  monto       numeric check (monto is null or monto >= 0),  -- ahorro: dólares
  comprobante text,                               -- ahorro: link o referencia
  creado_por  text,
  creado      timestamptz not null default now()
);
create index if not exists registro_fecha_idx on public.registro (fecha);
alter table public.registro enable row level security;
drop policy if exists registro_todo on public.registro;
create policy registro_todo on public.registro for all to authenticated using (public.mi_clave() is not null) with check (public.mi_clave() is not null);
revoke all on public.registro from anon;
alter publication supabase_realtime add table public.registro;
