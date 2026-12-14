---
name: abrir
description: Carga el cerebro de este agente (CEREBRO.md, el índice, las novedades y la bandeja). Úsala al empezar una sesión si el cerebro no se cargó solo, o cuando la persona pide «abre el cerebro», «recarga el cerebro» o «qué hay de nuevo».
---

# Abrir el cerebro

Normalmente no hace falta: el paquete `brain` carga el cerebro solo al abrir la sesión, y lo vuelve a
cargar después de compactar. Si en tu contexto ya hay un bloque que empieza con «Cerebro de…», el
cerebro está abierto.

Usa esta skill cuando ese bloque no está, o cuando la persona quiere ver qué cambió.

## Pasos

1. Desde la carpeta del agente, ejecuta el programa:

   ```bash
   node "<carpeta de esta skill>/../../programa/brain.mjs" contexto
   ```

   El programa está en la carpeta `programa/` del paquete, dos niveles arriba de la carpeta de esta
   skill. Trae los cambios de git, también los del cerebro de empresa, pone al día la copia de las reglas
   de empresa y muestra `CEREBRO.md`, el índice y las novedades.

2. Lee lo que mostró. Guarda dos datos para el resto de la sesión:
   - **Sesión:** el nombre de esta sesión. Va en `--sesion` cada vez que anotes o cierres.
   - **Programa:** la línea exacta para llamar al programa.

3. Dile a la persona, en dos o tres líneas, lo que importa:
   - Si hay mensajes en la bandeja. Ofrece recibirlos con `brain:recibir`.
   - Si hay sesiones sin compilar y qué dejaron pendiente.
   - Si git no pudo traer los cambios. En ese caso el cerebro puede estar desactualizado: dilo.
   - Si aparece la línea «Permiso», la persona solo puede leer este cerebro. Dilo: aquí se consulta,
     no se anota. Lo que quiera proponer se manda con `brain:entregar` desde un agente donde sí escribe.

4. Si la línea «Git» dice que no se pudieron traer los cambios, no sigas como si nada: avisa antes de
   cambiar páginas.

5. Si el programa dice que las reglas de empresa cambiaron, lee `reglas-de-empresa.md` entero antes de
   seguir, y dile a la persona en una línea qué cambió. Mandan desde ese momento.

## Qué no se lee al abrir

El diario no se lee entero. Se busca en él solo cuando haga falta el detalle de una sesión pasada.
