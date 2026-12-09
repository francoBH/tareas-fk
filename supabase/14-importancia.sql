-- IMPORTANCIA 1 A 5 (9-dic-2026, pedido de Franco): «Mi semana» ordena por importancia, no por fecha.
-- 1 = lo más importante · 5 = lo menos · null = sin marcar. La ven y la cambian los tres.
-- Aditivo: una tarea sin importancia se comporta exactamente como antes.
alter table public.tareas add column if not exists importancia smallint
  check (importancia is null or importancia between 1 and 5);

-- El historial anota también los cambios de importancia (resto de la función, igual al vivo del 9-dic).
create or replace function public.tareas_historial() returns trigger
language plpgsql security definer set search_path = public as $$
declare yo text := public.mi_clave();
begin
  if tg_op = 'INSERT' then
    insert into historial(tarea_id, persona, campo, despues) values (new.id, coalesce(yo, new.creado_por), 'creada', to_jsonb(new.nombre));
    return new;
  end if;
  if new.estado is distinct from old.estado then insert into historial(tarea_id, persona, campo, antes, despues) values (new.id, yo, 'estado', to_jsonb(old.estado), to_jsonb(new.estado)); end if;
  if new.fecha is distinct from old.fecha then insert into historial(tarea_id, persona, campo, antes, despues, motivo) values (new.id, yo, 'fecha', to_jsonb(old.fecha), to_jsonb(new.fecha), nullif(trim(new.motivo_fecha), '')); end if;
  if new.prio is distinct from old.prio then insert into historial(tarea_id, persona, campo, antes, despues) values (new.id, yo, 'prio', to_jsonb(old.prio), to_jsonb(new.prio)); end if;
  if new.importancia is distinct from old.importancia then insert into historial(tarea_id, persona, campo, antes, despues) values (new.id, yo, 'importancia', to_jsonb(old.importancia), to_jsonb(new.importancia)); end if;
  if new.resp is distinct from old.resp then insert into historial(tarea_id, persona, campo, antes, despues) values (new.id, yo, 'resp', to_jsonb(old.resp), to_jsonb(new.resp)); end if;
  if new.tipo is distinct from old.tipo then insert into historial(tarea_id, persona, campo, antes, despues) values (new.id, yo, 'tipo', to_jsonb(old.tipo), to_jsonb(new.tipo)); end if;
  if new.nombre is distinct from old.nombre then insert into historial(tarea_id, persona, campo, antes, despues) values (new.id, yo, 'nombre', to_jsonb(old.nombre), to_jsonb(new.nombre)); end if;
  if new.recurrencia is distinct from old.recurrencia and (new.recurrencia - 'dia') is distinct from (old.recurrencia - 'dia') then
    insert into historial(tarea_id, persona, campo, antes, despues) values (new.id, yo, 'recurrencia', old.recurrencia, new.recurrencia); end if;
  return new;
end $$;
revoke all on function public.tareas_historial() from public, anon, authenticated;
