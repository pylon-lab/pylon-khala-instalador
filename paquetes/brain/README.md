# El paquete `brain`

30 nov 2026 · Etapa 1 de la [ruta de Khala](../../pylon-khala/docs/ruta.md). Versión 0.1.2, del
2 de diciembre de 2026.

Es lo que hace funcionar el cerebro de un agente dentro de Claude Code: seis skills, tres eventos y un
programa pequeño. Sigue el formato de `C:\dev\pylon-khala\docs\especificacion.md`.

## Qué trae

```text
paquete/
  .claude-plugin/plugin.json   el nombre del paquete: brain
  skills/                      abrir, anotar, cerrar, compilar, entregar, recibir
  hooks/hooks.json             los tres eventos de Claude Code
  programa/brain.mjs           lo que tiene que ser exacto
```

| Pieza | Qué hace | Quién la ejecuta |
| --- | --- | --- |
| Las skills | Lo que pide criterio: qué anotar, a qué página va, qué importa de un mensaje | El agente |
| Los eventos | Cargar el cerebro al abrir, guardar antes de compactar y al salir | Claude Code, solo |
| El programa | Horas, nombres de archivo, encabezados, índice, salud y git | Las skills y los eventos |

## Lo que pasa solo

```mermaid
flowchart LR
  A["Se abre la sesion"] --> B["Trae cambios de git<br/>y carga CEREBRO.md,<br/>indice y novedades"]
  B --> C["Se trabaja:<br/>el agente anota"]
  C -->|"decision o correccion"| D["Commit y subida<br/>en el momento"]
  C -->|"Claude Code compacta"| E["Commit local<br/>y recarga del cerebro<br/>con lo ya anotado"]
  E --> C
  C -->|"la persona cierra"| F["Resumen, indice, salud,<br/>commit y subida"]
  C -->|"se cierra la ventana"| G["Commit y subida<br/>de lo anotado.<br/>Queda sin resumen"]
```

| Evento de Claude Code | Qué hace el programa |
| --- | --- |
| `SessionStart` | Trae los cambios. Le pasa al agente `CEREBRO.md`, el índice, las novedades, el aviso de bandeja y las reglas de uso. Después de compactar, además le devuelve lo que la sesión ya había anotado |
| `PreCompact` | Guarda lo anotado con un commit local |
| `SessionEnd` | Guarda y sube lo anotado, en un proceso aparte. La sesión queda sin resumen: la siguiente la ve en «novedades» |

Si la carpeta no es un agente, los tres eventos no hacen nada.

## Las órdenes del programa

Se llama con `node programa/brain.mjs <orden>`, desde la carpeta de un agente.

| Orden | Qué hace |
| --- | --- |
| `contexto` | Muestra lo que se carga al abrir |
| `sesion` | Dice la sesión actual y su archivo de diario |
| `anotar` | Agrega una entrada al diario de la sesión. Pone la hora y la autoridad. Sube en el momento si es decisión o corrección |
| `cerrar` | Escribe el resumen, regenera el índice, revisa la salud, guarda y sube |
| `guardar` | Hace el commit de `brain/` y lo sube |
| `indice` | Regenera `brain/index.md` |
| `salud` | Revisa encabezados, enlaces, fuentes, tamaños, fechas vencidas y secretos |
| `pendientes` | Lista los diarios que faltan compilar |
| `compilada` | Marca diarios como compilados |
| `entregar` | Deja un mensaje en la bandeja de otro agente (`brain/mensajes-entrada/`), o en `brain/mensajes-salida/` de este si ese agente no está en la computadora |
| `mensajes` | Muestra los mensajes recibidos y marca los repetidos y los no autorizados. Hasta el 9-dic-2026 se llamó `bandeja`, que sigue valiendo |
| `recibido` | Saca un mensaje de la bandeja y lo guarda en `brain/fuentes/recibidos/` |

Las dos carpetas de mensajes del cerebro son `brain/mensajes-entrada/`, la bandeja, con los mensajes que le
dejaron al agente, y `brain/mensajes-salida/`, con los suyos por repartir. Hasta el 9-dic-2026 se llamaron
`brain/bandeja/` y `brain/salida/`. Un agente que ya existía las conserva con ese nombre hasta que se muda,
y el programa mira cuáles tiene cada agente: si tiene alguna de las de ahora, usa las de ahora; si no, y tiene
alguna de las de antes, las de antes; si no tiene ninguna, le nacen con el nombre de ahora. La regla está en
`carpetasDeMensajes`, y el núcleo tiene la misma en su `comun.mjs`. La mudanza la hace el núcleo, con
`agente.mjs mudar-mensajes`.

Si en un agente ya mudado queda algún mensaje en una carpeta de antes, porque lo dejó una computadora con la
versión anterior del paquete, el cerebro no lo mueve: lo cuenta y lo dice al abrir y en la orden `mensajes`
(«Hay 1 mensaje en la carpeta de antes; el cartero lo recoge en su próxima pasada»). Lo recoge el cartero.

## Qué necesita cada computadora

- **Node 18 o superior.** El programa no usa ninguna librería.
- **Git, con el correo de la persona configurado** (`git config user.email`). De ahí sale quién anota.
- El agente tiene que ser su propio repositorio. Si la carpeta está dentro de otro repositorio, el
  programa no toca git.

## Cómo se activa en un agente

Son dos pasos. Lo primero va en el `.claude/settings.json` del agente y dice que ese agente usa el
paquete, pero **no lo instala**: se probó el 30-nov-2026 y la aplicación de escritorio no carga nada
solo con esto. Lo segundo es instalar el paquete en cada computadora, una vez:

```text
claude plugin marketplace add C:/dev/pylon-brain
claude plugin install brain@pylon
```

Ese segundo paso todavía no se hizo en ninguna computadora. En la computadora de prueba, `claude` no está en el
PATH: hay que llamar al ejecutable que trae la aplicación por su ruta completa.

El `settings.json` del agente:

```json
{
  "extraKnownMarketplaces": {
    "pylon": { "source": { "source": "directory", "path": "C:/dev/pylon-brain" } }
  },
  "enabledPlugins": { "brain@pylon": true }
}
```

Cuando `pylon-brain` esté en GitHub, la fuente cambia a `{ "source": "github", "repo": "organizacion/pylon-brain" }`.

Las skills quedan como `/brain:abrir`, `/brain:anotar` y las demás.

## Cómo decide la autoridad

La pone el programa, no el texto. El agente solo dice quién habló:

| `--dijo` | Autoridad que se anota |
| --- | --- |
| `persona` | `gerencia` si su correo está en el equipo `gerencia` de `sistema-gobernanza/datos/permisos.yaml`; si no, `miembro` |
| `externo` | `externo` |
| `agente` | `agente` |

Si no encuentra el archivo de permisos junto al agente, anota `miembro` y lo avisa al abrir. La
autoridad `responsable` todavía no se asigna: el archivo de permisos no dice quién es responsable de
cada agente.

## Cuando la persona solo puede leer el cerebro

Desde la versión 0.1.2. Una persona puede tener en su computadora un agente que su equipo solo lee, por
ejemplo un mentor. Ahí no se anota: nada de lo que guarde podría subir.

| Momento | Qué hace el programa |
| --- | --- |
| Al abrir | Le pregunta al remoto si aceptaría una subida, sin subir nada. Si responde que no hay permiso, lo recuerda y el contexto lleva la línea «Permiso» |
| `anotar`, `cerrar`, `guardar`, `recibido` | Se niegan, no dejan nada en el disco y le dicen al agente que lo proponga con `entregar` desde un agente donde la persona sí escribe |
| `entregar` a ese agente | El mensaje va directo por la salida del agente de origen |
| El remoto rechaza una subida por permisos | Deshace lo guardado y deja la copia igual a la del remoto. Lo que había queda en un stash de git, por si el rechazo fue un error |
| Al abrir, si había cambios sin subir | Intenta subirlos. Si el remoto los rechaza por permisos, los deshace igual |

Una falla de red no cuenta como falta de permiso: en ese caso lo anotado queda guardado en la computadora
y sube en la siguiente ocasión.

## Lo que se probó

El 30 de noviembre de 2026, con una copia del agente de ejemplo `marca-aurora`, un repositorio git
propio y un remoto local. Se llamó al programa directamente y se simularon los tres eventos.

| Se probó | Resultado |
| --- | --- |
| Cargar el cerebro al abrir | Bien. 3.000 caracteres con seis páginas |
| Anotar; una decisión se sube en el momento | Bien |
| Rechazar una entrada con una contraseña | Bien |
| Compactar: commit local y recarga con lo anotado | Bien |
| Salir sin cerrar: guarda y sube en proceso aparte | Bien. El evento vuelve en 0,1 segundos |
| La sesión siguiente ve la que quedó sin cerrar | Bien |
| Entregar a un agente presente, a uno ausente y a uno que no recibe | Bien |
| Bandeja: mensaje repetido y remitente no autorizado | Bien |
| Cerrar: resumen, índice, salud, commit y subida | Bien |
| Salud con una página mal hecha | Encuentra los cinco errores |
| Carpeta que no es un agente, y agente dentro de otro repositorio | No hace nada, o no toca git |

## Lo que no se probó

- **El paquete instalado en Claude Code.** El 30-nov-2026 se abrió un agente de marca en la aplicación y
  el paquete no cargó: ni el cerebro al inicio ni las skills. La causa es que no está instalado en la
  computadora (ver «Cómo se activa en un agente»). Lo que sí se comprobó: `claude plugin validate`
  acepta el paquete y reconoce sus seis skills y sus tres eventos. Sigue sin verse a la aplicación
  cargando las skills y disparando los eventos.
- **Las skills con un agente real.** Están escritas, pero ningún agente las ha seguido todavía.
- Dos personas subiendo a la vez al mismo cerebro.
- Un remoto de GitHub. Se usó un remoto en una carpeta.

## Lo que se midió

Claude Code corta en 10.000 caracteres lo que un evento de inicio le pasa al agente. Con páginas cuyo
resumen ronda los cien caracteres, el índice deja de entrar completo cerca de las 60 páginas. Cuando
no entra, el programa pasa lo que cabe y le dice al agente que lea `brain/index.md`. El planteamiento
estimaba unas 3.000 palabras: el tope real es menor.

## Lo que falta de la etapa 1

- El piloto: una marca, un mentor y `area-empresa`, con datos reales, en una computadora de prueba.
- Pedido de GitHub cuando la persona solo tiene lectura en el agente de destino. Es de la etapa 2.
- Las órdenes `salud`, `permisos` y `nuevo` como skills. `salud` ya existe como orden del programa.
