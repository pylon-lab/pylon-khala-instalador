---
name: cerrar
description: Cierra la sesión de trabajo con el cerebro - escribe el resumen, lleva a las páginas lo de bajo riesgo, valida, guarda y sube. Úsala cuando la persona dice que terminó («cerramos», «eso es todo», «hasta mañana») o pide «cierra la sesión».
---

# Cerrar la sesión

`BRAIN` es la línea «Programa» del contexto que se cargó al abrir. Si no la tienes, el programa es
`programa/brain.mjs`, dos carpetas arriba de la carpeta de esta skill, y se llama con `node`.

## Pasos

1. **Anota lo que falte.** Repasa la conversación: si hubo una decisión, una corrección, un hecho o un
   aprendizaje que no anotaste, anótalo ahora con `brain:anotar`.

2. **Lleva a las páginas lo de esta sesión.** Sigue los pasos 3 a 6 de `brain:compilar`, pero solo con
   las entradas de esta sesión. Si una entrada pide cambiar una página de mayor autoridad, o no estás
   seguro de dónde va, déjala: la recogerá la siguiente compilación.

3. **Escribe el resumen.** Tres a seis líneas, para quien abra la siguiente sesión:
   - Qué se hizo y qué quedó decidido.
   - Qué quedó pendiente, y de quién depende.
   - Qué se le entregó a otro agente.

   No repitas las entradas una por una, y no pongas tareas con fecha: esas van a la fuente oficial.

4. **Cierra con el programa.** Regenera el índice, revisa la salud, guarda y sube:

   ```bash
   BRAIN cerrar --sesion 2026-11-28-ana-aurora-a3f --compilada <<'FIN'
   Se aprobó la campaña de diciembre, que arranca el 1 y usa videos verticales. Queda pendiente
   definir el presupuesto diario.
   FIN
   ```

   Pon `--compilada` solo si todas las entradas de la sesión ya llegaron a las páginas, o no
   necesitaban página. Si dejaste alguna, no lo pongas: el diario queda como `cerrada` y la
   compilación la recoge.

   Con PowerShell, el resumen va en `--texto 'resumen'`.

5. **Lee lo que respondió el programa.**
   - Si la salud muestra un `ERROR`, arréglalo y ejecuta `BRAIN guardar --mensaje "arreglos de salud"`.
   - Si dice que no se pudo subir, díselo a la persona: el cerebro quedó guardado solo en esta
     computadora.
   - Si dice que las reglas de empresa cambiaron, lee `reglas-de-empresa.md` entero: si la sesión
     sigue, mandan desde ya.

6. **Dile a la persona, en dos líneas,** qué quedó guardado y qué quedó pendiente.

## Si la sesión sigue después de cerrar

Se puede seguir anotando. Al terminar, cierra otra vez: el resumen nuevo reemplaza al anterior.
