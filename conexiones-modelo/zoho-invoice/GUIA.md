# Guía de la conexión a Zoho Invoice

9 dic 2026 · Construida en la primera empresa a pedido de su agente comercial. Es una guía, no un
programa: lo que sigue es lo que conviene saber antes de construir la propia.

## Para qué sirve

Que un agente consulte Zoho Invoice y arme cotizaciones en borrador. Lee organizaciones, clientes,
catálogo, cotizaciones y facturas. Crea una cotización y cambia una que siga en borrador. **No envía
nada:** enviar la cotización lo hace una persona en Zoho.

## Qué piezas necesita

| Pieza | En Zoho Invoice |
| --- | --- |
| Servidor de herramientas | Sí, propio. Cada herramienta pide de qué organización se trata, por nombre o por número, y no adivina |
| Autorizador | Sí. Pide los tres valores de la llave sin mostrarlos y los guarda juntos, cifrados |
| Prueba | Sí |
| Revisor, canal de avisos, vigía | No hicieron falta |
| Lo que guarda | Sin experiencia todavía: las fuentes no anotan nada fuera de la llave |

## La llave: quién la consigue y cómo

Es **una sola conexión para la empresa**, con permisos por agente, en lugar de una por agente o por
persona.

- Se crea en la consola de Zoho como un cliente propio, del tipo que Zoho llama «Self Client». No tiene
  pantalla de inicio de sesión.
- La llave son tres valores: el identificador del cliente, su secreto y una llave de renovación. La de
  renovación no vence.
- El cliente propio pertenece a un usuario de Zoho. **No sirve para generar la llave de otra persona.**
  Si más adelante cada persona necesita la suya, hace falta una aplicación con inicio de sesión.
- Para darla de baja se borra ese cliente en la consola de Zoho.

## Qué ve y qué no ve

- Ve **todas las organizaciones** del usuario de Zoho que creó el cliente.
- A Zoho se le pidió lo mínimo: leer contactos, leer el catálogo, leer las facturas, y leer, crear y
  cambiar cotizaciones.
- Una cotización que ya se envió no la toca.
- No puede enviar: la orden de envío no existe en el programa, y la cotización se crea marcada para no
  enviarse.

## Permisos: qué conviene anotar

En el archivo de permisos de gobernanza se anota, por agente, cuál de estas dos cosas puede hacer:

| Permiso | Qué permite |
| --- | --- |
| `leer` | Organizaciones, clientes, catálogo, cotizaciones y facturas |
| `cotizar` | Crear una cotización y cambiar una que siga en borrador |

- En la primera empresa el agente comercial lee y cotiza, y el de administración solo lee.
- Un agente que no aparece no ve ninguna herramienta de la conexión: el servidor arranca vacío y dice por
  qué.
- El nombre del agente admite un comodín al final, para dar el mismo permiso a una familia de agentes.
- Quién aparece en Zoho como autor de lo que el agente escribe: falta confirmarlo.

## Lo que guarda

Sin experiencia todavía. La llave va cifrada en la carpeta de llaves, no en `datos-conexiones\`.

## Límites y costos

- La llave es de un solo usuario de Zoho: todo lo que haga cualquier agente entra con ese usuario.
- No hay envío, ni cambios sobre cotizaciones ya enviadas.
- Planes, precios y topes de uso de Zoho: Sin experiencia todavía.

## Tropiezos conocidos

Sin experiencia todavía: la bitácora no anota tropiezos al construirla. La prueba del permiso por agente
pasa sus casos; la bitácora no dice si se probó contra el Zoho real.

## Recomendaciones

- Empezar con una sola conexión y repartir por agente en el archivo de permisos.
- Pedirle a Zoho solo los permisos que el trabajo necesita.
- Dejar el envío fuera del programa: que la cotización la revise y la envíe una persona.
- Hacer que cada herramienta pregunte de qué organización se trata, cuando el usuario tiene varias.

## Qué va en la ficha de la herramienta

Para qué usa la empresa Zoho Invoice; qué organizaciones hay y para qué es cada una; cómo está armado el
catálogo; quién responde por las cotizaciones y quién las envía; las reglas generales, por ejemplo que el
agente solo deja borradores; y qué agente guarda el detalle. En la primera empresa de esta herramienta
solo estaba escrito el permiso.
