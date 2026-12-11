# Conexiones de modelo

9 dic 2026 · Una **conexión** es el puente entre un agente y una herramienta de la empresa: Slack, Notion,
WhatsApp y las demás. Cada empresa construye las suyas. Khala no reparte conexiones hechas: trae esta
carpeta, con una **conexión de modelo** por herramienta.

## Qué es y qué no es

- **Es una guía** con lo aprendido al construir esa conexión en la primera empresa: cómo se consigue la
  llave, qué ve y qué no ve, qué límites tiene, dónde se tropezó y qué se recomienda.
- **Tiene la misma forma de carpetas que una conexión real,** para copiarla como punto de partida.
- **No es un programa listo.** No trae llaves, datos ni decisiones tomadas: qué herramientas se conectan
  y quién las usa lo decide cada empresa. Donde no hubo experiencia, dice «Sin experiencia todavía».

## Las cinco partes de usar una herramienta

| Parte | Qué es | Dónde vive |
| --- | --- | --- |
| 1. El mecanismo | Los programas que entran a la herramienta | `conexiones\<nombre>\programa\`, en la empresa |
| 2. La llave | El permiso secreto de cada persona | La carpeta `llaves\` de cada computadora, cifrada |
| 3. El permiso | Qué agente puede usar la conexión y para qué | El archivo de permisos de gobernanza. Esa parte se publica en el cerebro de empresa, para que la lea toda computadora |
| 4. La ficha de la herramienta | Qué hay adentro de la herramienta y para qué sirve cada cosa | Una página en el cerebro de empresa |
| 5. La forma de trabajo | Cómo la usa cada agente en su oficio | El cerebro, las rutinas y los datos de cada agente |

Para que un agente use una conexión tienen que abrir **tres candados**: que el equipo de la persona pueda
abrir ese agente, que ese agente tenga permiso para esa conexión, y que la persona tenga su llave ahí.

## Cómo se construye una conexión propia

La regla: el agente que necesita una conexión no la construye. Se la pide a gobernanza, y gobernanza la
construye con gerencia. Del agente es solo el último paso: cómo la usa en su trabajo.

| Paso | Quién | Qué hace |
| --- | --- | --- |
| 1. Pedirla | Gobernanza, o el agente que la necesita | Dice qué herramienta hace falta y para qué trabajo |
| 2. Construirla | Gobernanza con gerencia | Lee la guía, decide lo que la guía deja abierto, copia la carpeta de modelo a `conexiones\<nombre>\` y escribe en `programa\` solo las piezas que esa herramienta necesita |
| 3. Guardarla | Gobernanza | `conexiones\` está al nivel de `agentes\` y sube al repositorio `conexiones` de la empresa. Lo que la conexión guarda no va ahí: va en `datos-conexiones\<nombre>\`, que nunca sube |
| 4. Conseguir las llaves | Cada persona, con gerencia | Cada quien autoriza la suya. Se guarda cifrada en `llaves\`; nunca en GitHub, en Drive ni en una conversación. Con cada llave se comprueba que se ve, y que no se ve, lo decidido |
| 5. Anotar el permiso | Gobernanza | En el archivo de permisos, sección «conexiones»: qué agente la usa y para qué. Junto a los permisos se anota qué equipo recibe cada llave. Al guardarlo, el motor del servidor lo publica solo en el cerebro de empresa; a mano, con `agente.mjs publicar-permisos` |
| 6. Escribir la ficha | Gobernanza con gerencia | Al encender la conexión, una página en el cerebro de empresa. La última sección de cada guía dice qué poner |
| 7. La forma de trabajo | Cada agente, con su persona | Cada agente anota en su cerebro y en sus rutinas cómo usa la herramienta |

Decidido el 9-dic-2026: el permiso por agente llega a la computadora de una persona por el cerebro de
empresa, donde gobernanza publica esa parte; y la ficha va también en el cerebro de empresa, con la
plantilla `_plantilla\FICHA.md`. Sigue pendiente el cambio en Khala que deje a cada empresa guardar sus
conexiones en su repositorio.

## La forma de carpetas

```text
conexiones\<nombre>\
├─ programa\                   los programas que entran a la herramienta (sube a GitHub)
└─ servidor.json               solo si la conexión deja algo encendido en el servidor (sube a GitHub)

datos-conexiones\<nombre>\     lo que la conexión guarda en esa computadora (nunca sube a GitHub)
```

Lo que se guarda va aparte a propósito: la carpeta de la conexión es un repositorio, y así lo guardado no
se sube por error ni se pierde si esa carpeta se borra y se vuelve a bajar.

### Una conexión que deja un programa encendido en el servidor

Algunas conexiones tienen un programa que escucha todo el tiempo, como el lector de los grupos de WhatsApp.
Desde la 0.3.2, la conexión lo declara en un archivo `servidor.json`, en su carpeta:

```json
{ "encender": [ { "programa": "programa/whatsapp.mjs", "argumentos": ["encender"], "errores": "conector-errores.log" } ] }
```

`tarea.mjs crear`, que arma el encendido del servidor, lee ese archivo y agrega una línea por cada entrada: corre
el programa con Node, le pasa `--instalacion <carpeta de la instalación>` y manda los errores a
`datos-conexiones\<nombre>\`. El programa tiene que estar dentro de la carpeta de la conexión, y cerrarse solo
si ya hay otro igual encendido, porque el encendido se repite cada diez minutos. `argumentos` y `errores` pueden
faltar. Una conexión que no deja nada encendido no lleva este archivo.

## Las guías que hay

| Carpeta | Herramienta | Cuánta experiencia hay |
| --- | --- | --- |
| `_plantilla\` | La guía en blanco, la ficha en blanco y la carpeta del programa, vacía | Es el punto de partida de una conexión nueva |
| `slack\` | Slack | Construida y probada con dos personas |
| `notion\` | Notion | Construida y probada con cuatro llaves |
| `whatsapp\` | Los grupos de WhatsApp, solo lectura | Construida; lo que falta está en su guía |
| `fireflies\` | Las grabaciones de reuniones | Poca: se conoce el límite de su llave y la regla que sale de ahí |
| `zoho-invoice\` | Zoho Invoice, cotizaciones | Construida; probado el permiso por agente |
| `fasiacrm\` | FasiaCRM | Construida y probada con una sola llave |
