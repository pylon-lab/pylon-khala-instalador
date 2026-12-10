# Guía de la conexión a Notion

9 dic 2026 · Construida en la primera empresa y probada con cuatro llaves. Es una guía, no un programa: lo
que sigue es lo que conviene saber antes de construir la propia.

## Para qué sirve

Que el agente lea y escriba en el Notion de la empresa con la llave de quien está delante. El agente ve
en Notion lo que se le compartió a la conexión de esa persona, y Notion muestra quién hizo cada cambio.

## Qué piezas necesita

| Pieza | En Notion |
| --- | --- |
| Servidor de herramientas | No se escribió uno propio: se arranca el servidor local que publica Notion, con la llave de la persona. Da 24 herramientas |
| Autorizador | No hay. La llave se crea a mano en Notion y se guarda con una orden que la pide sin mostrarla |
| Prueba | Sí. Notion dice a qué conexión pertenece cada llave |
| Revisor, canal de avisos, vigía | No hicieron falta |
| Lo que guarda | Nada propio |

Los cuatro caminos que se miraron para conectar un agente:

| Camino | Entra como | Qué se supo |
| --- | --- | --- |
| La conexión oficial, con inicio de sesión dentro de la cuenta de Claude | La persona que la autoriza | No sirve si varias personas comparten esa cuenta |
| Las llaves que Notion da por espacio de trabajo | El espacio de trabajo | Solo en los planes Business y Enterprise. No se revisó |
| El servidor local que publica Notion, con la llave de una conexión | Esa conexión | Es lo que se usa. Notion avisa que ya no lo mantiene y que puede retirarlo |
| Un programa propio que llame a Notion | Esa conexión | Hay que escribirlo |

Qué usar a largo plazo en lugar del servidor local está sin decidir.

## La llave: quién la consigue y cómo

En Notion la conexión es **por persona**: las conexiones internas no cuestan, y dar de baja a alguien es
borrar la suya sin tocar la de nadie más.

1. Un propietario del espacio de trabajo entra a las herramientas para desarrolladores y crea una
   conexión nueva.
2. Le pone nombre: el nombre del sistema, un punto y el correo de la persona sin el dominio. Es lo que
   Notion mostrará como autor.
3. En la configuración elige qué puede hacer la conexión y copia la llave.
4. En el acceso al contenido marca las páginas que verá.

- Se crea además una **conexión de reserva** del sistema, con acceso a todo. La usa lo que corre solo y
  todavía no tiene conexión propia. Cuando un agente tenga tareas programadas, se le crea la suya.
- Una persona sin llave no entra: **no hereda la de reserva**.
- La llave no vence. Notion permite ponerle vencimiento y no se usó.
- La llave se guarda en el servidor y viaja a la computadora de la persona en un sobre cifrado.

## Qué ve y qué no ve

- Ve solo las páginas marcadas. **Compartir una página comparte todo lo que tiene dentro.**
- El selector de Notion solo deja marcar páginas de primer nivel: no se puede compartir una sección y
  dejar fuera una página de adentro.
- **Escribir es todo o nada.** Quien ve una sección también puede cambiarla.
- Notion no separa filas dentro de una tabla: quien ve la tabla ve todas sus filas.
- En la primera empresa las conexiones leen, actualizan e insertan contenido y leen los usuarios con su
  correo. No leen ni escriben comentarios.
- Comprobado con cada llave: se preguntó por una tabla de cada sección, y cada conexión vio y no vio
  exactamente lo decidido. Lo que no ve, Notion lo responde como «no se encontró».

## Permisos: qué conviene anotar

- **El reparto, por equipo y sección por sección,** escrito en los datos de gobernanza. Cada persona
  recibe lo de su equipo.
- **Quién firma.** Con una persona delante, firma la persona, con cualquier agente que use. Si el agente
  corre solo, firma el agente o la conexión de reserva.
- **Qué agentes la usan.** En la primera empresa Notion todavía no mira el permiso por agente: cualquier
  agente que la persona abra usa su llave. Lo decidido es que haga falta la llave y además el permiso.

## Lo que guarda

Nada en `datos-conexiones\`. La llave va cifrada en la carpeta de llaves.

## Límites y costos

- Las conexiones internas no cuestan. Falta comprobar si Notion pone un tope a cuántas se pueden crear.
- El servidor local baja su programa de internet al arrancar: la primera vez tardó unos minutos.
- Sobre otros costos o límites del plan: Sin experiencia todavía.

## Tropiezos conocidos

- **Una página con contraseñas dentro de una sección que ven todos.** Como no se puede dejar fuera una
  página de adentro, hubo que sacarla de ahí antes de compartir la sección.
- **La búsqueda de Notion no devuelve todo.** Para hacer el mapa hay que bajar página por página.
- **El agente no sabe que un rechazo es a propósito.** Ante un «no se encontró» propuso compartir la
  página. Hay que decirle en sus instrucciones que puede ser algo que su equipo no ve, y que eso lo
  decide gerencia.
- Un servidor sin llave se ve «fallido», igual que uno roto. Conviene que se vea distinto.
- Una columna llamada «Clave» puede ser un código y no una contraseña. Se puede saber sin leer los
  valores, mirando si cada valor repite otros datos de su misma fila.
- En el sistema anterior de la primera empresa, reintentar a ciegas una escritura creó duplicados, y los
  invitados de Notion aparecían como identificadores sin nombre que hubo que emparejar a mano.
- La primera idea fue pasar la llave por una variable de entorno. Se descartó: queda legible para
  cualquier programa de ese usuario.

## Recomendaciones

- Antes de repartir, recorrer todo el Notion con la conexión de reserva y mostrarle el mapa a quien decide.
- Sacar del espacio de trabajo cualquier página con contraseñas: un agente no debería leerlas.
- Después de crear o cambiar una conexión, correr la comprobación y compararla con el reparto escrito.
- Al escribir: releer antes de reintentar, archivar y nunca borrar, y dejar el enlace de lo escrito.

## Qué va en la ficha de la herramienta

Para qué usa Notion la empresa; qué secciones y tablas hay y para qué sirve cada una; qué equipo ve cada
sección; quién responde por cada una; las reglas generales de escritura; y qué agente guarda el detalle.
En la primera empresa ese inventario estaba en los datos de gobernanza, que solo ve gerencia.
