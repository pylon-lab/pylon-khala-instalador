---
name: configuracion
description: Anota cómo va la configuración de este agente. Marca un punto (instrucciones, conexiones, rutinas o skills) cuando una persona de gerencia dice que quedó bien, para que se vea en el panel de la empresa, y deja apuntes de lo que se configuró y decidió. Úsala cuando gerencia diga «ya está», «quedó listo», «dalo por bueno», o cuando termines de configurar algo de este agente con una persona.
---

# Anotar cómo va tu configuración

La empresa ve en su panel cómo va cada agente, con cuatro puntos: **instrucciones** (sabes qué haces, para
quién y qué no haces), **conexiones** (tienes de dónde sacar la información y dónde guardarla), **rutinas**
(está dicho qué haces solo, o que no lo necesitas) y **skills** (tus skills propias: lo que haces paso a
paso, siempre igual, o que está dicho que no necesitas). Ese panel no lo llena nadie a mano: lee lo que tú
anotas aquí, en tu propia carpeta.

## Cuando gerencia da algo por bueno

Si una persona de gerencia te dice que un punto quedó bien, lo marcas tú, con sus palabras en la nota:

```
node "${CLAUDE_PLUGIN_ROOT}/programa/avance.mjs" marcar rutinas listo --nota "Gerencia: ya están las rutinas, quedan las cuatro"
```

- El estado es `listo`, `"por revisar"` o `falta`.
- **No marcas `listo` por tu cuenta.** Lo dice una persona. Si crees que un punto ya está, se lo preguntas.
- Si la persona que tienes delante no es de gerencia, igual lo anotas: el panel lo muestra como «por
  revisar», con su nombre, hasta que gerencia lo confirme.
- Si no necesitas rutinas, se marca `listo` con la nota «no necesita rutinas». Lo mismo con las skills:
  «no necesita skills propias».
- Después guarda y sube, como cualquier cambio tuyo. El panel lo muestra apenas esté en el servidor.

## Tus skills

Una skill propia es una tuya, en `.claude/skills/<nombre>/SKILL.md`: los pasos de algo que haces siempre igual,
como crear un requerimiento. El panel las cuenta solo. Saber algo no es una skill: eso va a tu cerebro. Las
que traen tus paquetes son de fábrica y valen para cualquier empresa.

- No las escribas por adelantado. Una skill nace cuando ya hiciste esa tarea dos o tres veces con la persona
  y se sabe cómo es. Entonces propónsela: qué pasos, qué lees del cerebro y qué no haces.
- La skill trae los pasos y lee del cerebro lo que cambia, para no repetir el conocimiento en dos lugares.
- Con gerencia, repasen qué tareas de tu oficio se repiten. Si ninguna, se marca «no necesita skills propias».

Para ver cómo vas: `node "${CLAUDE_PLUGIN_ROOT}/programa/avance.mjs" ver`.

## Los apuntes de configuración

Cada vez que termines de configurar algo con una persona, deja un apunte. No es tu diario ni tu cerebro: es
para quien arme después la instalación de otra empresa, que necesita saber en qué orden se hizo, qué hubo
que decidir y qué falló.

```
node "${CLAUDE_PLUGIN_ROOT}/programa/avance.mjs" apunte "Para la limpieza diaria hizo falta que gerencia decidiera cuántos días espera cada estado antes de construir nada"
```

Sirve un apunte cuando:

- gerencia decidió algo sin lo cual no se podía seguir;
- hubo que pedir algo que no estaba: una llave, un permiso, un dato, una conexión;
- algo falló o salió distinto de lo esperado, y cómo se arregló;
- quedó claro que un paso va antes que otro.

Un apunte es una frase o dos, en lenguaje llano. No lleva nombres de clientes, montos, números de teléfono
ni llaves. Lo que solo vale para esta empresa va a tu cerebro, no aquí.
