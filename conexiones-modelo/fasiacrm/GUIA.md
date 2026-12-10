# Guía de la conexión a FasiaCRM

9 dic 2026 · Construida en la primera empresa y probada con la llave de gerencia desde su agente
comercial. Es una guía, no un programa: lo que sigue es lo que conviene saber antes de construir la propia.

## Para qué sirve

Que un agente trabaje en el CRM de la empresa: las conversaciones con clientes, repartidas en bandejas, y
lo que FasiaCRM agrega encima, que es el embudo de ventas, las tareas y el catálogo.

## Qué piezas necesita

FasiaCRM ya ofrece sus propias herramientas para agentes, con un inicio de sesión estándar. Por eso no
hizo falta escribirlas: la conexión es un **puente** entre el agente y ese servicio.

| Pieza | En FasiaCRM |
| --- | --- |
| Servidor de herramientas | Un puente. Le pasa al agente las herramientas de FasiaCRM, 45 en la prueba, y aplica el filtro de la empresa |
| Autorizador | Sí. Consigue la llave de una persona con su inicio de sesión |
| Prueba | Sí |
| Revisor, canal de avisos, vigía | No hicieron falta |
| Lo que guarda | Sin experiencia todavía: las fuentes no anotan nada fuera de la llave |

## La llave: quién la consigue y cómo

La llave es **por persona**.

1. El autorizador registra en FasiaCRM un cliente con el nombre del sistema y el de la persona.
2. Abre el navegador. La persona entra con su usuario de FasiaCRM y acepta.
3. FasiaCRM devuelve un código a esa misma computadora, y el autorizador lo cambia por la llave.
4. Pregunta a FasiaCRM qué cuenta quedó conectada y **solo guarda la llave si el usuario es el de esa
   persona**.

La llave de acceso vence y el puente la renueva solo, y vuelve a guardarla. Si otra sesión la renovó
antes, lee la nueva. Cómo se da de baja a una persona: Sin experiencia todavía.

## Qué ve y qué no ve

- Ve lo que ve en FasiaCRM el usuario dueño de la llave.
- La empresa puede sacarle bandejas a un agente con un **filtro propio**. El puente las quita de las
  listas, rechaza que se las pidan por número y rechaza leer o escribir en una conversación de ellas.
- **Ese filtro no es un permiso de FasiaCRM:** el usuario de la llave sí ve esas bandejas.
- Los contactos son de toda la cuenta y se siguen viendo, con filtro o sin él.
- Para que FasiaCRM mismo deje fuera una bandeja, la llave tendría que ser de un usuario con rol de
  agente que no esté en esa bandeja.

## Permisos: qué conviene anotar

- Qué agentes pueden usar la conexión. Un agente que no aparece no ve ninguna herramienta: el servidor
  arranca vacío y dice por qué.
- Qué bandejas no ve cada agente. En la primera empresa el agente comercial la usa sin la bandeja de
  administración.
- El nombre del agente admite un comodín al final, para dar el mismo permiso a una familia de agentes.

## Lo que guarda

Sin experiencia todavía. La llave va cifrada en la carpeta de llaves, no en `datos-conexiones\`, y ese archivo cambia
cada vez que el puente la renueva.

## Límites y costos

- El filtro de bandejas protege dentro del sistema de la empresa, no dentro de FasiaCRM.
- Planes, precios y topes de uso: Sin experiencia todavía.

## Tropiezos conocidos

- Las herramientas de FasiaCRM son las mismas que usa la conexión oficial que se autoriza dentro de la
  cuenta de Claude. Si varias personas comparten esa cuenta, autorizarla ahí le presta el CRM de una a
  todas: la regla de la primera empresa es que nada personal se conecta dentro de la cuenta de Claude.
- Dos sesiones abiertas a la vez pueden renovar la misma llave. El puente lo resuelve leyendo la que la
  otra sesión ya guardó.
- Probado con una sola llave. Con una segunda persona: Sin experiencia todavía.

## Recomendaciones

- Si la herramienta ya trae sus propias herramientas para agentes, hacer un puente y no reescribirlas.
- Guardar la llave solo después de comprobar que la cuenta conectada es la de esa persona.
- No confiar en el filtro para algo reservado de verdad: para eso, un usuario de FasiaCRM que no esté en
  esa bandeja.
- Probar el filtro por los tres lados: que la bandeja no aparezca en la lista, que no se pueda pedir por
  número y que no se pueda abrir una de sus conversaciones.

## Qué va en la ficha de la herramienta

Para qué usa la empresa el CRM; qué bandejas hay y para qué es cada una; qué equipo atiende cada bandeja
y quién responde; cómo se usan el embudo, las tareas y el catálogo; las reglas generales de atención; y
qué agente guarda el detalle. En la primera empresa de esta herramienta solo estaba escrito el permiso.
