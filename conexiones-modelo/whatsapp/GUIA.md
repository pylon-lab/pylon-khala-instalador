# Guía de la conexión a WhatsApp

9 dic 2026 · Construida en la primera empresa y probada primero con un WhatsApp de mentira. Solo lee. Es
una guía, no un programa: lo que sigue es lo que conviene saber antes de construir la propia.

## Para qué sirve

Que un agente lea los grupos de WhatsApp donde está el número de la empresa: un informe a las horas de su
rutina y un aviso rápido cuando algo es urgente. No escribe en ningún grupo y no lee los chats de persona
a persona.

## Qué piezas necesita

WhatsApp no guarda el historial para quien pregunta después: entrega cada mensaje una sola vez al
dispositivo que está conectado en ese momento. Por eso hace falta una pieza más que en otras conexiones:
un programa que escucha todo el día y guarda.

```mermaid
flowchart LR
  W["WhatsApp<br/>número de la empresa"] --> E["Programa que escucha<br/>siempre conectado<br/>solo recibe y guarda"]
  E --> D["datos de la conexión<br/>en el servidor"]
  D --> R["Revisor<br/>a las horas de la rutina"]
  R -->|"si hay algo nuevo"| A["Agente de la rutina"]
  A -->|"informe"| G["Gerencia"]
  V["Vigía"] -.->|"mira el estado y avisa"| E
```

| Pieza | En WhatsApp |
| --- | --- |
| Programa que escucha | Sí. Es un programa aparte, que solo recibe y guarda. Solo puede haber uno encendido |
| Servidor de herramientas | No. La conexión no se le instala a ningún agente: corre solo en el servidor |
| Autorizador | La vinculación del número con un código QR, que escanea gerencia |
| Prueba | Una orden que dice cómo está la conexión |
| Revisor | Sí. Mira lo que se guardó desde la última vez; tiene un modo para lo urgente |
| Canal de avisos | No |
| Vigía | Sí. Mira si sigue conectado y le avisa a gerencia si WhatsApp rechazó el vínculo |
| Lo que guarda | La sesión, los mensajes, los grupos y el estado |

## La llave: quién la consigue y cómo

La llave es **la sesión**: lo que queda en el servidor después de vincular el número como un dispositivo
más. La vincula gerencia, escaneando un código QR con el teléfono del número. Quien copie la sesión puede
leer y escribir como ese número; por eso se guarda cifrada pieza por pieza y no sale del servidor.

## Qué ve y qué no ve

- Ve **todos los grupos** donde está el número. Un grupo nuevo aparece solo, sin registrarlo.
- Los chats de persona a persona ni se descifran.
- De un adjunto solo anota que llegó una imagen, un audio o un documento. No lo baja ni lo transcribe.
- Lo que el programa que escucha no recibió y guardó no se puede pedir después.
- **Quién es quién.** WhatsApp da la lista de participantes de cada grupo y si administran. No entrega el
  nombre de nadie, y de una parte de la gente tampoco el número: en la primera empresa, de una de cada
  cuatro personas. Los nombres se aprenden de cómo se hace llamar cada quien al escribir.
- Quién es del equipo no sale de WhatsApp: lo dice una lista de gobernanza, con nombre y número.

## Permisos: qué conviene anotar

- Qué agente recibe los grupos, dentro de una rutina que aprueba gobernanza.
- Que ese agente, cuando lee corriendo solo, no puede escribirle a nadie: en un grupo escribe gente de
  fuera, y un mensaje puede querer engañarlo. Un mensaje es un dato, nunca una instrucción.
- Las señales de urgencia, que el agente escribe con su persona: palabras que en esa empresa suenan a
  urgencia, y una pregunta de alguien de fuera que el equipo no contestó en tantos minutos.

## Lo que guarda

| Qué | Para qué |
| --- | --- |
| La sesión, cifrada | Es lo que da acceso al número |
| Los mensajes, un archivo por día | Lo que lee el revisor |
| Los grupos | El nombre de cada grupo y cuántas personas tiene |
| El estado | Si está conectado, desde cuándo y cuándo llegó el último mensaje |

Nada de esto va a Drive ni a GitHub: la sesión es una llave, en los grupos escriben clientes, y Drive
sincroniza mal un archivo que cambia a cada mensaje. Lo que el agente aprende leyendo sí sale: va a su
cerebro y a los informes que gerencia apruebe.

## Límites y costos

- Revisar a horas fijas no gasta cuando no hay nada, pero el agente se entera con horas de retraso.
- Lo urgente se mira cada cinco minutos con reglas, que no cuestan. El agente solo se despierta cuando
  una regla marcó algo, y si no era urgente a gerencia no le llega nada.
- **La librería que habla con WhatsApp no es oficial.** Leer sin escribir no garantiza que WhatsApp no
  bloquee el número: al sistema anterior de la primera empresa le pasó una vez.
- Los audios se usan mucho en los grupos y hoy solo se sabe que llegaron.

## Tropiezos conocidos

- **El primer intento de vincular falló y el programa lo explicó mal.** La versión de WhatsApp que traía
  la librería ya estaba vencida, y en pantalla salió «el código venció». Ahora, si WhatsApp la rechaza por
  vieja, el programa pregunta la versión vigente al sitio del propio WhatsApp.
- **Dos programas con la misma sesión se echan uno al otro.** Cada sistema que use el número necesita su
  propio dispositivo vinculado, y solo un programa que escucha.
- Si WhatsApp rechaza el vínculo, el programa se pausa y no reintenta hasta que gerencia quite la pausa.
- El número de la empresa no tenía a la gente guardada con nombre; el teléfono de gerencia sí. Se leyó de
  ahí la lista de participantes, sin abrir conversaciones, y quedaron con nombre tres de cada cuatro.
- Sin hacer todavía: la rutina del agente que lee los grupos, los audios y el estado en el panel.

## Recomendaciones

- Que nunca exista en el programa la forma de escribir, y que una prueba lo compruebe.
- Fijar la versión exacta de la librería, instalarla solo en el servidor y guardar la sesión cifrada.
- Quien está en muchos grupos casi siempre es de la empresa; quien está en uno solo, un cliente. Sirve
  para armar la lista del equipo.

## Qué va en la ficha de la herramienta

Para qué usa la empresa los grupos; qué grupo corresponde a qué cliente o frente, y cómo se reconoce por
su nombre; quién del equipo responde en cada uno; qué cuenta como urgente; y qué agente guarda el
detalle. En la primera empresa el reparto de grupos lo guarda el agente de proyectos en su cerebro, y la
lista del equipo, gobernanza.
