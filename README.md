# Pylon Khala: instalador

Pylon Khala es un framework para armar el sistema de agentes de una empresa: qué agentes hay, quién puede
usar cada uno, cómo se comunican y qué corre solo. Este repositorio tiene las versiones listas para
instalar. **No se edita a mano:** cada versión se publica desde el taller de Pylon.

La versión publicada es **Khala 0.3.4**. Qué trae está en [VERSIONES.md](VERSIONES.md) y qué
cambió, en [notas/0.3.4.md](notas/0.3.4.md).

| Qué hay | Para qué |
| --- | --- |
| `paquetes/brain` | El cerebro de cada agente: lo que sabe y cómo lo guarda |
| `paquetes/core` | El núcleo: quién usa cada agente y con qué llave, las rutinas, los mensajes entre agentes, el panel y el instalador |
| `conexiones-modelo/` | Guías para que cada empresa construya sus conexiones a las herramientas. No son programas listos |
| `notas/` | Una nota por versión: qué cambió y qué hay que hacer al pasar a ella |
| `instalar.mjs` | Instala una computadora nueva con la versión que aprobó su empresa |
| `.claude-plugin/marketplace.json` | El índice que lee Claude para instalar los paquetes |

## Versiones

Cada versión lleva una etiqueta de git con su número, como `v0.3.4`. Khala lleva un solo número
de versión para todos sus paquetes. Una empresa instala la versión que aprobó, no la última que exista.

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
