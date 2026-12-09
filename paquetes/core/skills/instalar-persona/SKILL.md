---
name: instalar-persona
description: Instala a una persona en su computadora, desde el servidor central: sus agentes, sus paquetes, sus llaves y la comprobación de identidad. Úsala cuando gerencia pide «instala a tal persona», «instala esa computadora» o «pásale sus llaves a tal persona». Solo en el servidor central, que es donde están las llaves.
---

# Instalar a una persona en su computadora

La instalación corre entre dos sesiones de Claude: esta, en el servidor central, y una abierta en la
computadora de la persona, con el control remoto encendido. Tú diriges; la otra sesión ejecuta allá.

```mermaid
sequenceDiagram
  participant S as Servidor (esta sesión)
  participant N as Computadora de la persona
  S->>S: estado: ¿la persona tiene todo listo?
  S->>N: encargo: preparar la computadora
  N->>S: pedido de llaves, con un código
  S->>N: paquete de llaves, con el mismo código
  N->>S: informe: llaves probadas e identidad
```

Los programas están en `${CLAUDE_PLUGIN_ROOT}/programa/`. En la computadora nueva, antes de instalar
ningún paquete, los mismos programas están en la copia del origen:
`%USERPROFILE%\.claude\plugins\marketplaces\<sistema>\paquetes\core\programa\`.

## Reglas

- **Nunca muestres ni leas una llave.** Los programas no las muestran; no abras los archivos `.llave`.
- **El código tiene que coincidir.** El del pedido y el del paquete son el mismo. Si no coinciden, no
  envíes nada y avisa a gerencia.
- **No inicies sesión por nadie.** La cuenta de GitHub y la sesión de Google las inicia la persona, en
  su computadora. Tampoco apruebes permisos por ella.
- **Si un paso falla, detente** y dile a gerencia el mensaje exacto. No improvises un arreglo.
- La llave de reserva, la de `sistema`, no sale del servidor. El programa se niega.

## Pasos

### 1. Ver si la persona está lista

Desde la carpeta de la instalación, la que tiene `khala.json`:

```text
node "${CLAUDE_PLUGIN_ROOT}/programa/instalar.mjs" estado <persona>
```

`<persona>` es su correo sin el dominio, en minúsculas. Lo que salga como `FALTA` lo resuelve gerencia
antes de seguir: su lugar en el archivo de permisos y en GitHub, y sus conexiones en cada herramienta.
Los `aviso` no detienen: una persona puede no usar Slack.

### 2. Preparar su computadora

Pídele a gerencia el nombre de la sesión abierta en la computadora de la persona y mándale este encargo,
con los datos de la instalación (están en `khala.json`):

```text
Encargo de instalación desde el servidor. Ejecuta en orden; si algo falla, detente y dime el error exacto.
No leas archivos .llave ni cambies la cuenta de GitHub.

1. claude plugin marketplace add https://github.com/<organización>/<sistema>-instalacion.git
   (si ya está: claude plugin marketplace update <sistema>)
2. node "$env:USERPROFILE\.claude\plugins\marketplaces\<sistema>\paquetes\core\programa\instalar.mjs" computadora --organizacion <organización> --sistema <sistema> --correo <correo de la persona> --nombre "<Nombre Apellido>"
3. Devuélveme la salida COMPLETA, sin recortar la línea «publica:».
```

Si el informe trae `FALTA`, se resuelve allá y se repite la misma orden: lo ya hecho no se repite. Lo
más común: falta un programa, o la persona no conectó su cuenta de GitHub o no aceptó la invitación.

### 3. Mandarle sus llaves

Con la línea `publica:` del pedido, en el servidor:

```text
node "${CLAUDE_PLUGIN_ROOT}/programa/instalar.mjs" sobres <persona> --publica <texto>
```

Comprueba que el `codigo` es el mismo del pedido. Después mándale a la otra sesión:

```text
node "$env:USERPROFILE\.claude\plugins\marketplaces\<sistema>\paquetes\core\programa\instalar.mjs" recibir --paquete <texto del paquete>
```

Tiene que correrlo desde la carpeta de uno de los agentes de la persona, y devolverte la salida.

### 4. La sesión de Google, si la instalación la exige

Si el informe dice que falta iniciar sesión con Google, la otra sesión lanza, con un tiempo límite de al
menos 6 minutos:

```text
node "$env:USERPROFILE\.claude\plugins\marketplaces\<sistema>\paquetes\core\programa\google-entrar.mjs"
```

Se abre el navegador de esa computadora y la persona entra con su cuenta de la empresa. Después:

```text
node "$env:USERPROFILE\.claude\plugins\marketplaces\<sistema>\paquetes\core\programa\identidad.mjs" ver
```

### 5. Comprobar con un agente abierto

La persona abre una sesión nueva en la carpeta de uno de sus agentes. Al abrir debe llegar el cerebro
y, si la instalación exige identidad, la línea «Identidad de … comprobada». Dile a gerencia qué quedó
hecho y qué no se pudo comprobar.
