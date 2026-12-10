# Guía de la conexión a Slack

9 dic 2026 · Construida en la primera empresa y probada contra el Slack real con dos personas. Es una
guía, no un programa: lo que sigue es lo que conviene saber antes de construir la propia.

## Para qué sirve

- Que una persona le pida a su agente «mira tal canal y saca lo que dijo tal persona», y que el agente
  lea, busque, baje un archivo y escriba **como esa persona**.
- Que un revisor mire a horas fijas lo nuevo de los canales, y cada pocos minutos lo urgente.
- Que el sistema le avise a gerencia por Slack y le entregue ahí sus informes.

## Qué piezas necesita

| Pieza | En Slack |
| --- | --- |
| Servidor de herramientas | Sí. Dice con quién está conectado, lista las conversaciones, lee una, busca, baja un archivo y escribe. Después se le sumó crear un canal e invitar gente; no tiene cómo sacar a nadie |
| Autorizador | Sí. Corre solo en el servidor, que es el único que guarda el secreto de la aplicación |
| Prueba | Sí. Pregunta a Slack de quién es la llave |
| Revisor | Sí. Mira los canales públicos donde está el robot; tiene un modo para lo urgente |
| Canal de avisos | Sí. Los avisos y los informes salen firmados por el robot |
| Vigía | No hizo falta |
| Lo que guarda | Casi nada: los mensajes los guarda Slack |

## La llave: quién la consigue y cómo

La empresa crea **una sola aplicación propia en Slack** y cada persona la autoriza una vez con su usuario.
Slack entrega una llave distinta a cada persona. Quien crea la aplicación obtiene la suya en la página de
la aplicación; las demás siguen este recorrido:

```mermaid
sequenceDiagram
  participant P as Persona, en su navegador
  participant K as Slack
  participant S as Servidor de la empresa
  participant C as Computadora de la persona
  S->>P: Le da un enlace que vale diez minutos
  P->>K: Lo abre y acepta, con su propia sesión de Slack
  K->>P: La devuelve a la dirección de retorno, con un código de un solo uso
  P->>S: El código llega al servidor
  S->>K: Lo cambia por la llave y comprueba quién autorizó
  S->>C: Le pasa la llave en un sobre cifrado
```

- La dirección de retorno la configura gerencia una vez. Sirve la portada del sitio web de la empresa:
  Slack exige una dirección segura y basta con que la página cargue.
- **El robot** es uno solo por aplicación y se llama como el sistema. Su llave la pega gerencia y vive
  solo en el servidor. Lo usa todo lo que corre sin una persona delante.
- **Dar de baja** es desactivar a la persona en Slack: según la ayuda de Slack, sus llaves se anulan.
  Falta comprobarlo con una persona de verdad.

## Qué ve y qué no ve

| Llave | Ve | No ve |
| --- | --- | --- |
| La de una persona | Lo mismo que ella ve en Slack: canales, chats privados, chats de grupo y archivos | Lo de otras personas. Con la llave de una segunda persona se intentó leer 15 conversaciones privadas de la primera y Slack negó las 15 |
| La del robot | Los canales donde está. A los públicos se une solo; a los privados hay que invitarlo | Los chats privados entre dos personas, nunca: Slack no tiene ese permiso |

El revisor trabaja con el robot, así que solo cubre lo que se habla en canales públicos. En la primera
empresa tres de cada cuatro mensajes iban por chats privados.

## Permisos: qué conviene anotar

- **Quién firma.** Con una persona delante, se usa su llave y firma ella. Si el agente corre solo, el robot.
- **Dónde se puede escribir.** El servidor de herramientas tiene una opción que se niega a escribir en
  chats privados y de grupo. Está en el programa: no depende de que el agente obedezca. En la primera
  empresa se dejó apagada durante la prueba.
- **Qué agentes la usan.** En la primera empresa Slack todavía no mira el permiso por agente: cualquier
  agente que la persona abra usa su llave. Lo decidido es que haga falta la llave y además el permiso.
- **Los permisos del robot se agregan de a poco.** Agregar uno es cambiar la definición de la aplicación y
  volver a instalarla. Si se agrega un permiso de persona, cada persona tiene que autorizar otra vez.
- **Propuesta, sin decidir:** que en un canal compartido la persona apruebe el texto antes de publicarlo.
- **Sin decidir:** usar las llaves de las personas para analizar sus chats privados. Es otro uso del que
  aceptaron; pide una política escrita y revisión legal.

## Lo que guarda

Las llaves de persona y la del robot van cifradas en la carpeta de llaves, no en `datos-conexiones\`. El secreto de la
aplicación se guarda aparte, cifrado, solo en el servidor. El revisor recuerda qué mensajes ya marcó, para
no avisar dos veces; las fuentes no dicen en qué archivo.

## Límites y costos

- En el plan gratuito de Slack solo se ven los últimos 90 días, también para el agente, y hay un tope de
  diez aplicaciones. Una sola aplicación para todos ocupa un lugar.
- El revisor no gasta: es un programa. Con algo más de cien canales tardó unos nueve segundos por vuelta.

## Tropiezos conocidos

- **La conexión oficial que se autoriza dentro de la cuenta de Claude se descartó.** Si varias personas
  comparten esa cuenta, quien la autoriza le presta su Slack a todas. Hay que quitarla o bloquearla.
- **El enlace se abre con la sesión de Slack de la persona correcta.** Si el navegador tiene la sesión de
  otra, Slack autoriza como esa otra. El autorizador lo nota por el correo y no guarda nada. Si quien abrió
  por error ya tenía su conexión, tampoco le anula la llave: Slack puede devolver la misma que ya tenía.
- **La aplicación tiene dos interruptores de rotación de llaves.** El de las llaves de aplicación se
  activó sin querer y no se puede apagar; no afecta. El que importa es el de las llaves de persona:
  activado, la llave vence cada doce horas. Debe quedar apagado.
- No se probó contra el Slack real bajar un archivo, ni cómo ve otra persona un mensaje del agente.

## Recomendaciones

- Decidir antes si el servidor guarda las llaves de todos: quien lo controla puede leer los chats privados
  de todos. En la primera empresa se recomendó que no, y gerencia decidió que sí.
- Poner la regla de dónde se escribe en el programa, no en las instrucciones del agente.

## Qué va en la ficha de la herramienta

Para qué usa Slack la empresa; qué canales hay y para qué sirve cada grupo; quién responde en cada uno;
las reglas generales, por ejemplo si se coordina en canales o por privado; a dónde llegan los avisos; y
qué agente guarda el detalle. En la primera empresa no había un inventario de canales escrito.
