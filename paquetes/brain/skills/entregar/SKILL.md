---
name: entregar
description: Le deja un mensaje a otro agente - un extracto literal, un pedido de cambio, un aviso, una consulta o una respuesta. Úsala cuando algo de esta sesión le sirve o le corresponde a otro cerebro, cuando CEREBRO.md dice que algo no se guarda aquí, cuando quieres proponerle un cambio a un mentor, o cuando la persona dice «pásale esto a», «avísale a» o «proponle a».
---

# Entregar a otro agente

Una sesión escribe en un solo cerebro: el de la carpeta donde se abrió. Lo que le toca a otro agente
no se escribe en sus páginas. Se le deja un mensaje, y ese agente decide qué hace con él.

`BRAIN` es la línea «Programa» del contexto que se cargó al abrir. Si no la tienes, el programa es
`programa/brain.mjs`, dos carpetas arriba de la carpeta de esta skill, y se llama con `node`.

## Qué tipo de mensaje

| Tipo | Qué es | Ejemplo |
| --- | --- | --- |
| `extracto` | Un pedazo literal de una reunión o de un documento que le corresponde al otro | Lo que se dijo de precios, para `area-finanzas` |
| `pedido` | Una propuesta de cambio. El otro la evalúa | «Evalúa esto como práctica general de contenido» |
| `aviso` | Algo que el otro debe saber. No pide nada | «Se creó tal tarea en la fuente oficial» |
| `consulta` | Una pregunta que no se pudo hacer en el momento | |
| `respuesta` | Lo que se contesta a una consulta recibida | |

## Cómo se escribe

- **Literal.** Lleva la cita textual y quién la dijo, entre corchetes. No la resumas: el otro agente
  no estuvo en esta sesión y necesita las palabras exactas.

  ```text
  [Ana] Mandar las piezas de la semana juntas, en un solo mensaje, redujo las idas y vueltas con el
  cliente de Aurora. Propongo evaluarlo como práctica general.
  ```

- **Que se entienda solo.** Di de qué marca, de qué campaña y de qué fecha hablas.
- **Solo lo que le toca.** No copies la sesión entera.
- Sin contraseñas ni llaves: el programa rechaza el mensaje si las detecta.

## Cómo se entrega

```bash
BRAIN entregar --para mentor-contenido --tipo pedido --fuente "sesión 2026-11-28-ana-aurora-a3f" <<'FIN'
[Ana] Mandar las piezas de la semana juntas, en un solo mensaje, redujo las idas y vueltas con el
cliente de Aurora. Propongo evaluarlo como práctica general.
FIN
```

Con PowerShell, el contenido va en `--texto 'contenido'`.

## Ahora o en su turno

Un mensaje espera, por defecto, el **turno** del otro agente: la rutina en que ese agente recibe su
bandeja, como el seguimiento del día de un agente de proyectos. Ahí lo usa junto con todo lo demás.

Agrega `--prioridad ahora` solo cuando no puede esperar a ese turno: un cliente molesto, algo que vence
antes del próximo turno, o una decisión de gerencia que alguien tiene que ejecutar ya. Con «ahora», el
motor despierta al otro agente en el momento. Ante la duda, no lo marques: un «ahora» de más le cuesta un
despertar al otro agente y le corta su orden.

`--para` es el nombre del repositorio del otro agente. Si no sabes cuál es, mira el directorio de
agentes: `../area-empresa/brain/paginas/guias/directorio-de-agentes.md`.

El programa elige el camino:

| Situación | Qué hace |
| --- | --- |
| El otro agente está en esta computadora y la persona puede escribir en él | Deja el mensaje en su bandeja y lo sube |
| El otro agente está en esta computadora, pero la persona solo puede leerlo | Lo deja en la carpeta de salida de este agente, `brain/mensajes-salida/`, y lo sube. Queda a la espera de reparto |
| El otro agente no está en esta computadora | Igual: va a `brain/mensajes-salida/` y queda a la espera de reparto |
| El otro agente no acepta mensajes de este | No entrega, y lo dice. Su lista `recibe_de` no incluye a este agente |

El programa dice en qué carpeta quedó el mensaje: no hace falta ir a buscarlo. Las dos carpetas de mensajes
son `brain/mensajes-entrada/`, la bandeja, y `brain/mensajes-salida/`; en un agente que no se ha mudado
todavía se llaman `bandeja` y `salida`.

«A la espera de reparto» quiere decir que el cartero del servidor lo pasa a la bandeja del otro agente
en su siguiente pasada. Díselo así a la persona: el mensaje ya salió, pero todavía no llegó.

## Después de entregar

Dile a la persona a quién se le entregó y qué. Y menciónalo en el resumen al cerrar la sesión.
