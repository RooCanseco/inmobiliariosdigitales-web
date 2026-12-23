-- Comunidad privada: miembros, clics de la oferta y ajustes. Se corre UNA vez en Supabase → SQL Editor,
-- antes de desplegar id-envios, id-panel y wa-agente. No manda nada: todo queda apagado (cierre_activo vacío).

do $$
declare t text;
begin
  -- Mismo tipo que comunidad.contactos.id, sea el que sea.
  select format_type(atttypid, atttypmod) into t from pg_attribute
   where attrelid = 'comunidad.contactos'::regclass and attname = 'id';
  execute format('create table if not exists comunidad.miembros (
    contacto_id %s primary key references comunidad.contactos(id) on delete cascade,
    plan text not null check (plan in (''anual_clase'', ''anual'', ''mensual'')),
    precio_usd numeric not null,
    bonos boolean not null default false,
    clase_fecha date,
    estado text not null default ''activo'' check (estado in (''activo'', ''baja'')),
    entro_en timestamptz not null default now(),
    baja_en timestamptz,
    registro text)', t);
end $$;
alter table comunidad.miembros enable row level security;
revoke all on comunidad.miembros from anon, authenticated;

insert into comunidad.ajustes (clave, valor) values
  ('cierre_activo', ''),          -- 'si' = salen los seguimientos después de la clase y el agente habla de la comunidad
  ('comunidad_activa', ''),       -- 'si' = salen los recordatorios del jueves a miembros
  ('comunidad_acceso_url', ''),   -- enlace para entrar a la comunidad (va en la bienvenida)
  ('comunidad_meet_url', ''),     -- sala fija de la sesión del jueves
  ('comunidad_bonos_url', ''),    -- carpeta o módulo con los 3 bonos
  ('comunidad_sin_sesion', '')    -- jueves sin sesión, separados por coma: 2027-04-01,2027-12-23
on conflict (clave) do nothing;

-- Registra que alguien con enlace personal abrió la oferta (p_plan null) o tocó un botón de pago.
create or replace function public.id_oferta(p_token text, p_plan text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_contacto comunidad.contactos.id%type;
  v_sesion comunidad.sesiones.id%type;
  v_tipo text := case when p_plan is null then 'abrio_oferta' else 'clic_pago' end;
begin
  if p_token is null or length(p_token) < 8 or length(p_token) > 100 then return; end if;
  if p_plan is not null and p_plan not in ('anual_clase', 'anual', 'mensual') then return; end if;
  select id into v_contacto from comunidad.contactos where token::text = p_token;
  if v_contacto is null then return; end if;
  -- Última clase que ya empezó y en la que estaba registrada.
  select s.id into v_sesion from comunidad.registros r join comunidad.sesiones s on s.id = r.sesion_id
   where r.contacto_id = v_contacto and s.inicio <= now() order by s.inicio desc limit 1;
  if v_sesion is null then return; end if;
  if exists (select 1 from comunidad.eventos e where e.contacto_id = v_contacto and e.sesion_id = v_sesion and e.tipo = v_tipo
              and (p_plan is null or e.datos->>'plan' = p_plan)) then return; end if;
  insert into comunidad.eventos (contacto_id, sesion_id, tipo, datos)
  values (v_contacto, v_sesion, v_tipo, jsonb_build_object('plan', p_plan));
end $$;
revoke all on function public.id_oferta(text, text) from public;
grant execute on function public.id_oferta(text, text) to anon, authenticated;
