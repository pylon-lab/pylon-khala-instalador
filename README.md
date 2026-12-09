# Pylon Khala: instalador

Pylon Khala es un framework para armar el sistema de agentes de una empresa: qué agentes hay, quién puede
usar cada uno, cómo se comunican y qué corre solo. Este repositorio tiene las versiones listas para
instalar. **No se edita a mano:** cada versión se publica desde el taller de Pylon.

La versión publicada es **Khala 0.2.0**. Qué trae está en [VERSIONES.md](VERSIONES.md) y qué
cambió, en [notas/0.2.0.md](notas/0.2.0.md).

| Qué hay | Para qué |
| --- | --- |
| `paquetes/brain` | El cerebro de cada agente: lo que sabe y cómo lo guarda |
| `paquetes/core` | Las conexiones a las herramientas, las rutinas, los mensajes entre agentes, el panel y el instalador |
| `notas/` | Una nota por versión: qué cambió y qué hay que hacer al pasar a ella |
| `.claude-plugin/marketplace.json` | El índice que lee Claude para instalar los paquetes |

## Versiones

Cada versión lleva una etiqueta de git con su número, como `v0.2.0`. Khala lleva un solo número
de versión para todos sus paquetes. Una empresa instala la versión que aprobó, no la última que exista.

## Qué no hay aquí

Nada de ninguna empresa: ni sus agentes, ni su configuración, ni sus llaves. Eso vive en los repositorios
privados de cada empresa. Tampoco las conexiones a herramientas que no usa toda empresa: esas son módulos
aparte, que cada empresa enciende si los necesita.

## Licencia

Una empresa puede bajar Khala, usarlo y adaptarlo para su propia operación. No puede redistribuirlo ni
ofrecerlo a terceros. Los términos completos están en [LICENSE.md](LICENSE.md): es la licencia PolyForm
Internal Use 1.0.0.
