# Pylon Khala: instalador

Pylon Khala es un framework para armar el sistema de agentes de una empresa: qué agentes hay, quién puede
usar cada uno, cómo se comunican y qué corre solo. Este repositorio tiene las versiones listas para
instalar. **No se edita a mano:** cada versión se publica desde el taller de Pylon.

La versión publicada es **Khala 0.3.10**. Qué trae está en [VERSIONES.md](VERSIONES.md) y qué
cambió, en [notas/0.3.10.md](notas/0.3.10.md).

| Qué hay | Para qué |
| --- | --- |
| `paquetes/brain` | El cerebro de cada agente: lo que sabe y cómo lo guarda |
| `paquetes/core` | El núcleo: quién usa cada agente y con qué llave, las rutinas, los mensajes entre agentes, el panel y el instalador |
| `conexiones-modelo/` | Guías para que cada empresa construya sus conexiones a las herramientas. No son programas listos |
| `notas/` | Una nota por versión: qué cambió y qué hay que hacer al pasar a ella |
| `instalar.mjs` | Instala una computadora nueva con la versión que aprobó su empresa |
| `INSTALAR.md` | La guía que sigue un agente para instalar Khala desde una sesión, paso a paso |
| `.claude-plugin/marketplace.json` | El índice que lee Claude para instalar los paquetes |

## Versiones

Cada versión lleva una etiqueta de git con su número, como `v0.3.10`. Khala lleva un solo número
de versión para todos sus paquetes. Una empresa instala la versión que aprobó, no la última que exista.

## Instalar desde una sesión con un agente

Es la forma más fácil, y sirve igual para el servidor de una empresa nueva que para la computadora de una
persona. Lo único que hace falta antes es tener instalada la aplicación (Claude o Codex) y haber entrado con la
cuenta. La persona abre una sesión en cualquier carpeta y pega este mensaje:

```text
Instala Khala en esta computadora. Primero baja la guía con esta orden de PowerShell: Invoke-WebRequest -UseBasicParsing https://raw.githubusercontent.com/pylon-lab/pylon-khala-instalador/main/INSTALAR.md -OutFile $env:TEMP\khala-INSTALAR.md . Después lee ese archivo entero y síguelo paso a paso.
```

El mensaje no lleva comillas a propósito: algunos programas las cambian por comillas curvas al copiar.

El agente pregunta qué se instala y con qué datos, instala los programas que falten, da los enlaces para crear
la cuenta y la organización de GitHub, corre la orden única y acompaña lo que sigue. La guía que lee es
[INSTALAR.md](INSTALAR.md). Nunca pide una contraseña: los ingresos los hace la persona en su navegador.

Con Codex hay que darle antes a la sesión permiso para correr órdenes y para salir a internet. Khala hoy
funciona con Claude: la guía lo dice y la orden única lo comprueba.

Las dos secciones que siguen son la misma instalación, hecha a mano.

## Instalar una computadora

Con Node 18 o superior, git y la cuenta de GitHub de la persona ya conectada (`gh auth login` y después
`gh auth setup-git`), en PowerShell:

```powershell
git clone --depth 1 https://github.com/pylon-lab/pylon-khala-instalador.git "$env:TEMP\khala-instalador"; node "$env:TEMP\khala-instalador\instalar.mjs" --organizacion <organización> --sistema <sistema> --correo <correo> --nombre "<Nombre Apellido>"
```

Lee en el repositorio de instalación de la empresa qué versión aprobó su gobernanza, baja esa versión, comprueba
que sea exactamente la aprobada y corre su instalador.

## Instalar el servidor de una empresa nueva

La primera computadora de una empresa es su servidor. Lo instala una persona de gerencia, con la misma orden y
la palabra `--servidor`. Antes hace falta que esa persona haya creado la organización de GitHub de la empresa
(gratuita, en <https://github.com/account/organizations/new>) y tenga su cuenta conectada en esa computadora:

```powershell
git clone --depth 1 https://github.com/pylon-lab/pylon-khala-instalador.git "$env:TEMP\khala-instalador"; node "$env:TEMP\khala-instalador\instalar.mjs" --servidor --organizacion <organización> --sistema <sistema> --correo <correo> --nombre "<Nombre Apellido>"
```

Crea los dos repositorios privados de la empresa, `instalacion` y `conexiones`; anota esta versión como la
aprobada; crea los dos agentes que toda empresa tiene, gobernanza y el cerebro de empresa; anota a esa persona
en gerencia; y deja encendidos el motor de rutinas y el panel. Con `--simular` dice lo que haría y no cambia
nada. Si la empresa ya está instalada, no toca nada.

## Qué no hay aquí

Nada de ninguna empresa: ni sus agentes, ni su configuración, ni sus llaves. Eso vive en los repositorios
privados de cada empresa. Tampoco las conexiones a las herramientas: cada empresa construye las suyas, con las
guías de `conexiones-modelo/`, y las guarda en un repositorio propio.

## Licencia

Una empresa puede bajar Khala, usarlo y adaptarlo para su propia operación. No puede redistribuirlo ni
ofrecerlo a terceros. Los términos completos están en [LICENSE.md](LICENSE.md): es la licencia PolyForm
Internal Use 1.0.0.
