# Guía de la conexión a `<herramienta>`

`<fecha>` · Una línea que diga qué herramienta es y en qué estado está esta guía: construida y probada,
construida sin probar, o solo estudiada. En toda la guía se escribe `<sistema>` y `<empresa>` en lugar de
nombres propios, y no se copian llaves, correos ni números de teléfono. Lo que no se sabe se escribe así:
«Sin experiencia todavía».

## Para qué sirve

Qué trabajo resuelve la conexión, dicho como lo pediría una persona: «que el agente lea tal cosa», «que
escriba tal otra». También lo que se decidió que no haga.

## Qué piezas necesita

De esta lista, cuáles lleva la conexión y qué hace cada una. Una conexión trae solo las que su herramienta
necesita.

| Pieza | Qué hace | ¿La lleva? |
| --- | --- | --- |
| Servidor de herramientas | Le da al agente las acciones sobre la herramienta: leer, buscar, escribir | |
| Autorizador | Consigue la llave de una persona y la guarda cifrada | |
| Prueba | Comprueba que una llave sirve y de quién es | |
| Revisor | Mira a horas fijas qué hay de nuevo y despierta a un agente solo si hay algo. Es un programa: no gasta | |
| Canal de avisos | Usa la herramienta como camino por donde el sistema le avisa a gerencia | |
| Vigía | Mira si la conexión sigue sana y avisa si hay un problema | |
| Lo que guarda | Los archivos que la conexión deja en `datos-conexiones\<nombre>\` | |

## La llave: quién la consigue y cómo

Si la llave es por persona o una sola para la empresa, y por qué. Quién la crea, paso a paso, qué tiene que
ser esa persona en la herramienta (dueña, administradora), si la llave vence, cómo llega a cada computadora
y cómo se da de baja a alguien.

## Qué ve y qué no ve

Qué alcanza a ver y a cambiar cada llave, y qué queda fuera aunque se quiera. Cómo se comprobó. Si la
herramienta deja limitar la llave o no.

## Permisos: qué conviene anotar

Qué escribir en el archivo de permisos de gobernanza: qué agentes la usan y para qué, quién firma lo que
se escribe, qué necesita aprobación. Lo que quedó como propuesta o sin decidir se dice así.

## Lo que guarda

Qué archivos deja la conexión en `datos-conexiones\<nombre>\`, para qué sirve cada uno y por qué no pueden
salir de esa computadora. Si no guarda nada, se dice. Esa carpeta está fuera de la conexión: nunca sube a
GitHub ni se copia a Drive, porque puede tener datos de clientes. Las llaves no van ahí: van en `llaves\`.

## Límites y costos

Lo que impone el plan de la herramienta (historial, cantidad de aplicaciones, licencias), lo que gasta la
conexión cuando corre y lo que no se puede hacer.

## Tropiezos conocidos

Lo que salió mal al construirla o al instalarla y cómo se resolvió, contado como «en la primera empresa
pasó que…». También lo que todavía no se probó.

## Recomendaciones

Lo que conviene hacer desde el primer día, en frases cortas que se puedan seguir sin leer el resto.

## Qué va en la ficha de la herramienta

Qué debe escribir la empresa en su ficha, la página del cerebro de empresa: para qué se usa, qué hay
adentro, quién responde, las reglas generales y qué agente guarda el detalle.
