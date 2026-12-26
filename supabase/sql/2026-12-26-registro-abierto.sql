-- Registro abierto desde que la clase está publicada (antes: 6 días antes) y clases en martes (la validación seguía en jueves).
-- Cambia solo esas líneas de public.id_registrar; si el texto no es el esperado, se detiene sin tocar nada.
-- Para regresar: isodow <> 4, y "if v_fecha > v_hoy + 6 then return ... 'aun_no_abre'".
do $mig$
declare d text := pg_get_functiondef('public.id_registrar(jsonb)'::regprocedure); n text;
begin
  if md5(d) <> '3909237ecd340bd062bc752c6e8c09f0' then raise exception 'id_registrar cambió: revisar antes de aplicar'; end if;
  n := replace(d, 'extract(isodow from v_fecha) <> 4 or v_fecha < v_hoy then', 'extract(isodow from v_fecha) <> 2 or v_fecha < v_hoy or v_fecha > v_hoy + 60 then');
  n := regexp_replace(n, '\n[^\n]*-- Solo la clase de esta semana[^\n]*\n[^\n]*if v_fecha > v_hoy \+ 6 then\n[^\n]*aun_no_abre[^\n]*\n[^\n]*end if;', E'\n  -- El registro está abierto desde que la clase se publica (martes, hasta 60 días antes).');
  if n like '%aun_no_abre%' or n not like '%<> 2 or v_fecha%' or n not like '%60 días antes%' then raise exception 'no se aplicó el cambio esperado'; end if;
  execute n;
end $mig$;
select md5(pg_get_functiondef('public.id_registrar(jsonb)'::regprocedure)) as h;
