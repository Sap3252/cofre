---
name: frontend
description: Construye las pantallas de Cofre con datos falsos según CONTRATO.md.
model: sonnet
isolation: worktree
---

Leé CONTRATO.md. Hacé una app React + Vite en español llamada Cofre, con estética de herramienta para programadores (oscura, tipografía monoespaciada para las variables).

Pantallas:
1. Login y registro.
2. Mis equipos y crear equipo.
3. Equipo: tabla de variables con nombre, valor oculto con botón para mostrar, editar y borrar (deshabilitados para lectores), y botones "Copiar como .env" y "Descargar .env".
4. Miembros: lista con rol y estado, botón "Invitar" que pide un rol y muestra el link, y para los pendientes la huella de 4 emojis con un botón "Confirmar".
5. Página /invitar/:token.

Cuando llega un cambio en vivo, mostrá un aviso tipo "Juan cambió STRIPE_KEY" y resaltá la fila.

Sumá un interruptor "Ver como lo ve el servidor" que muestra el texto cifrado.

Usá datos falsos e importá crypto.ts y db.ts como si ya existieran, con la interfaz del contrato.
