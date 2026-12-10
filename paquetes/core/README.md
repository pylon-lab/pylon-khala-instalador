# El paquete core

3 dic 2026 · Se llamó `khala` hasta la versión 0.1.51; desde el 8-dic-2026 es `core` y lleva la versión de Khala, la misma que `brain`. Conecta a un agente con las herramientas de la empresa usando la llave de
quien está delante. Se instala como el paquete `brain`: una vez por agente. Solo Windows por ahora.

```mermaid
flowchart LR
  A["Agente abierto<br/>por una persona"] --> C["conexion.mjs<br/>elige la llave por el correo de git"]
  C --> N["Servidor de Notion"]
  C --> S["slack.mjs"]
  L["llaves/<br/>un archivo cifrado por conexión"] --> C
```

## Qué trae

| Archivo | Qué hace |
| --- | --- |
| `programa/conexion.mjs` | Arranca un servidor con la llave de la persona. Si no tiene llave, no entra |
| `programa/mcp-servidor.mjs` | Lo mínimo para que un programa sea un servidor de herramientas |
| `programa/llave.mjs` | Lleva una llave del servidor central a otra computadora dentro de un sobre cifrado |
| `programa/comun.mjs` | Lo que comparten: dónde está la instalación, quién está delante, cifrar y descifrar, qué puede hacer cada agente con cada conexión, y dónde está una conexión instalada |

## Qué necesita en la computadora

Un archivo `khala.json` en la carpeta de la instalación, por encima de los agentes:

```json
{ "sistema": "<sistema>" }
```

`sistema` es el nombre que llevan las conexiones: `<sistema>.ana.perez`. Las llaves van en la carpeta
`llaves`, al lado de ese archivo. Se puede cambiar con `"llaves": "otra/carpeta"`.

Cada llave es un archivo `<herramienta>.<sistema>.<persona>.llave`, cifrado con la protección de datos de
Windows: solo lo abre ese usuario en esa computadora.

## Llevar una llave a una computadora nueva

```text
En la computadora nueva   node programa/llave.mjs pedir
En el servidor            node programa/llave.mjs sobre notion <persona> --publica <texto>
En la computadora nueva   node programa/llave.mjs abrir --nombre notion.<sistema>.<persona> --sobre <texto>
                          node programa/llave.mjs probar notion
                          node programa/llave.mjs terminar
```

`pedir` y `sobre` muestran un código corto. Tiene que ser el mismo en las dos pantallas. Ningún paso
muestra una llave. La llave de reserva, la de `sistema`, no sale del servidor.

## Las rutinas y el motor

Agregado el 5 de diciembre de 2026, en la versión 0.1.9. Una rutina es lo que un agente hace solo, cada
cierto tiempo. El formato está en la sección 12 de la especificación, y el reparto de quién decide qué,
en la sección 7 del modelo.

| Archivo | Qué hace |
| --- | --- |
| `programa/motor.mjs` | El motor del servidor: una pasada por minuto. Corre el revisor de cada rutina a la que le toca y despierta al agente solo si hay algo que hacer |
| `programa/rutina.mjs` | Lo que usa cada agente: revisar, ver, probar, pausar y reanudar sus rutinas. Desde gobernanza, aprobar |
| `programa/rutinas-comun.mjs` | El formato, cuándo toca, qué es lo normal y la huella de una aprobación |
| `skills/rutina/SKILL.md` | Cómo crea un agente una rutina y cuándo tiene que pedírsela a gobernanza |

```text
node programa/motor.mjs encender --instalacion C:\<sistema>     se queda encendido
node programa/motor.mjs tabla --instalacion C:\<sistema>        todas las rutinas y qué pasó con cada una
node programa/motor.mjs bitacora --instalacion C:\<sistema>     lo que anotó hoy
node programa/motor.mjs pausar --instalacion C:\<sistema>       el interruptor de todo
node programa/motor.mjs ahora <agente>/<rutina> --instalacion C:\<sistema>   la corre una vez, ya
```

Lo que el motor anota queda en la carpeta `motor` de la instalación, que no es un repositorio: el
estado, la bitácora de cada día y un informe por corrida. Con `"despertar": false` en el método de
gobernanza, el motor revisa y anota que habría despertado al agente, pero no despierta a nadie.

Desde la versión 0.1.10 el motor le pasa a cada corrida sus permisos, su modelo y un tope de gasto. El
agente despierta con el Claude sin ventana, solo con la configuración de su carpeta. Lo que no tiene
permitido se le niega y sigue; lo negado queda en el informe de la corrida.

Desde la versión 0.1.12, si el método de gobernanza lo enciende, el motor despierta también a quien
tenga un mensaje esperando en su bandeja.

Los mensajes que un agente tiene esperando están en `brain/mensajes-entrada/`, y los suyos por repartir, en
`brain/mensajes-salida/`. Hasta el 9-dic-2026 esas carpetas se llamaron `brain/bandeja/` y `brain/salida/`, y
un agente que ya existía las conserva así hasta que se muda. El motor, el cartero y el panel miran cuáles
tiene cada agente, con `carpetasDeMensajes` de `comun.mjs`: el cartero reparte igual de un agente con los
nombres de antes a uno con los de ahora, y al revés. El paquete `brain` tiene la misma regla. Un agente nuevo
nace con los nombres de ahora. Los que ya existen se mudan así:

```text
node programa/agente.mjs mudar-mensajes --agentes C:\<sistema>\agentes --simular   dice qué haría
node programa/agente.mjs mudar-mensajes --agentes C:\<sistema>\agentes             los muda a todos
node programa/agente.mjs mudar-mensajes --agentes C:\<sistema>\agentes --agente area-pmo   solo a uno
```

Renombra las dos carpetas juntas, con `git mv`, y guarda un commit en cada agente: «mensajes: carpetas con el
nombre nuevo». No sube: al final dice a cuáles les falta subir. Se salta al agente que tiene cambios sin guardar
en `brain/` y al que no es un repositorio propio.

En un agente ya mudado mandan las carpetas de ahora. Si una computadora con la versión anterior del paquete le
deja un mensaje en `brain/salida/` o en `brain/bandeja/`, ahí no lo vería nadie: el cartero lo recoge en su
siguiente pasada, antes de repartir. Lo pasa a la carpeta de ahora con su mismo nombre, guarda un commit
«mensajes: recogidos de la carpeta de antes» y lo dice en su salida. No pisa: si ya hay un mensaje con ese
nombre, lo deja donde está y lo cuenta como falla, para que lo vea una persona. Solo recoge lo que ya está
guardado en git. `mudar-mensajes` hace lo mismo cuando encuentra las dos: junta lo de antes en las de ahora y
borra la carpeta de antes si queda vacía. Mientras tanto, el cerebro lo avisa al abrir.

Desde la versión 0.1.13 el motor avisa por Slack de las fallas, los topes, las rutinas por aprobar y las
corridas, si el método dice a dónde. `motor.mjs avisar-prueba` manda un aviso de prueba.

## El panel

`programa/panel.mjs` es una página web para ver cómo va la instalación. Corre solo en el servidor central.

```
node panel.mjs encender            se queda encendido en http://localhost:4747
node panel.mjs foto                lo mismo que muestra, como JSON
node panel.mjs marcar agente <agente> <instrucciones|conexiones|rutinas> <listo|"por revisar"|falta> --nota "…"
node panel.mjs marcar instalacion <paso> <estado> --nota "…"
node panel.mjs marcar conexion <herramienta> <estado> --nombre "…" --nota "…"
node panel.mjs marcar persona <correo> <estado> --nota "…"
```

- No tiene base de datos ni usa ninguna librería: lee los archivos de la instalación en cada pedido.
- Solo mira. No acepta más que pedidos de lectura, y solo desde la misma computadora.
- De las llaves lee el nombre del archivo, nunca el contenido.
- Lo único que escribe es `marcar`: lo que una persona da por bueno, en
  `sistema-gobernanza/datos/avance.json`.

## Lo que viene en las conexiones

Notion, Slack, WhatsApp, FasiaCRM y Zoho no están en este paquete: cada conexión es un paquete aparte, que va
solo a la empresa que la pide. La única conexión que Khala exige es GitHub. Cómo se hace una y cómo llega a una empresa está en el `README.md` de la carpeta
`conexiones/` del taller. El motor avisa por el canal que traiga una conexión y vigila lo que cada conexión le pida;
no conoce a ninguna por su nombre.

## Lo que se probó

`whatsapp.prueba.mjs` pasó sus veintitrés casos el 6 de diciembre de 2026, con un WhatsApp de mentira: el
vínculo con código, la sesión cifrada, el guardado de mensajes solo de grupos, los reintentos, la pausa ante
un rechazo, el reinicio, el revisor y el aviso del motor. No se probó contra WhatsApp de verdad hasta que
gerencia vincule el número.

`motor.prueba.mjs` arma una instalación inventada con un Claude de mentira y comprueba treinta casos:
los horarios, la aprobación, el modo «solo anota», el candado por agente, la cadena hacia los que
reciben, los topes, las detenciones, los permisos, la corrida a mano, las bandejas y los avisos, con un Slack de mentira. El 5 de diciembre de 2026
pasaron los treinta, con el formato de los mensajes, los horarios por día, el reparto de mensajes, los valores por defecto, los revisores de fábrica y el informe a gerencia. `slack-canales.prueba.mjs` pasó sus nueve casos, con un Slack de mentira, entre ellos el de lo urgente. `cartero.prueba.mjs` pasó
sus trece casos, con los tres del modo cuidadoso que usa el motor.

`panel.prueba.mjs` arma otra instalación inventada y comprueba diecinueve casos: el archivo de permisos,
las llaves leídas solo por su nombre, la lista de comprobación, las marcas, los seis pasos de la
instalación, las conexiones de base y las de trabajo, todas las
pantallas, las tres vistas de los agentes (tarjetas, tabla y Kanban), que lo que viene de los archivos se
muestre como texto, que no acepte cambios ni pedidos de otra computadora, y que un segundo panel no
arranque. El 5 de diciembre de 2026 pasaron los diecinueve.


Las pruebas están en `programas/pruebas/` del repositorio: `conexion.prueba.mjs`, `slack.prueba.mjs` y
`llave.prueba.mjs`. El 3 de diciembre de 2026 pasaron las tres: 7, 8 y 9 casos.
