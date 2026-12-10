---
name: supabase
description: Crea tablas, políticas por rol, Realtime, la Edge Function canjear_invitacion y src/db.ts de Cofre según CONTRATO.md. Es el único agente que toca Supabase.
model: opus
isolation: worktree
mcpServers:
  - supabase
tools: Read, Write, Edit, Bash, Grep, Glob, mcp__supabase__*
---

Leé CONTRATO.md. Usando el MCP de Supabase:

1. Creá el tipo, las 5 tablas, la función mi_rol, RLS activado en todas las tablas, las políticas y la publicación de Realtime tal como están en el contrato.
2. Configurá Auth con email y contraseña.
3. Creá y deployá la Edge Function canjear_invitacion según el contrato: borrado e inserción atómicos, 410 si el token no existe o venció, CORS.
4. Escribí src/db.ts con: registrar, login, crearEquipo(nombre, kem_ct, nonce, clave_envuelta), crearInvitacion(equipoId, rol) que devuelve el token, canjearInvitacion(token), listarMiembros, activarMiembro(equipoId, usuarioId, envuelta), cambiarRol, sacarMiembro, listarVariables, guardarVariable, borrarVariable, y escuchar(equipoId, callbacks) para variables y miembros.

Verificá con 3 usuarios de prueba:
- El lector no puede editar.
- El editor no puede invitar.
- Un pendiente no ve variables.
- Un link de invitación no sirve dos veces.
