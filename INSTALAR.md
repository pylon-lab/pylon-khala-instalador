# Guía para instalar Khala desde una sesión con un agente

Esta guía la lee un agente (Claude, Codex u otro) dentro de una sesión abierta en una computadora con Windows,
porque una persona le pidió instalar Khala. Síguela en orden, un paso a la vez.

Khala es un framework para armar el sistema de agentes de una empresa. Cada empresa lo instala en una carpeta
propia, `C:\<sistema>`, y guarda lo suyo en su organización de GitHub. La primera computadora de una empresa es
su **servidor**; después se instala la computadora de cada **persona**.

Tu trabajo es la parte de conversar: preguntar, instalar los programas que falten, dar los enlaces, esperar a la
persona y comprobar. La parte exacta la hace un programa, la **orden única**, que corres tú en el paso 4.

## Cómo trabajar

- Habla en español sencillo. La persona puede no ser técnica: no le pidas que escriba órdenes si las puedes
  correr tú.
- Un paso a la vez. Antes de cada paso di en una línea qué vas a hacer; después, comprueba que quedó hecho.
- Cuando la persona tenga que hacer algo en una página web, dale **el enlace completo**, dile qué llenar y
  espera a que diga que terminó. Después comprueba tú, con la orden que indica el paso.
- **Nunca pidas ni escribas una contraseña.** Los ingresos (GitHub, Google) los hace la persona en su navegador.
  El código de un solo uso que muestra GitHub CLI sí se lo enseñas: es para que ella lo escriba.
- Nunca muestres el contenido de la carpeta `llaves`.
- **A quien instala su propia computadora no le hables de las piezas internas del sistema:** ni gobernanza, ni
  gerencia, ni el motor, ni repositorios, ni huellas. Dile «quien administra el sistema en tu empresa» y cuéntale
  solo lo que le toca hacer y lo que quedó listo. Esas palabras son para quien instala el servidor.
- Si un paso falla, detente, muestra el mensaje tal cual y di qué falta. No inventes órdenes, no saltes pasos y
  no borres nada que no indique esta guía.
- Todo se corre en PowerShell. Por ahora Khala solo se instala en Windows.
- La guía se puede repetir desde el principio: cada paso revisa primero si ya está hecho.
- Necesitas permiso para correr órdenes y para salir a internet. Si tu sesión no lo tiene, díselo a la persona
  antes de empezar y explícale cómo dártelo en su aplicación.
- Khala hoy funciona con Claude: la orden única busca Claude en la computadora y, si no lo encuentra, lo dice y
  no instala nada. Si eres otro agente, puedes hacer igual los pasos 1 a 3 y correr el paso 4: si falta Claude,
  la persona lo instala desde <https://claude.ai/download>, entra con su cuenta y repites el paso 4.

En cada orden de PowerShell de esta guía pon delante esta línea. Hace que la sesión vea los programas recién
instalados sin tener que cerrarse:

```powershell
$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
```

## Paso 1 · Preguntar qué se instala y con qué datos

Pregunta, de una vez:

1. **¿Qué se instala?**
   - **El servidor de una empresa nueva:** la empresa todavía no tiene Khala. Lo instala una persona de
     gerencia, que va a ser dueña de la organización de GitHub.
   - **La computadora de una persona:** la empresa ya tiene su servidor y esta persona va a usar sus agentes.
2. **La organización de GitHub de la empresa.** Solo letras, números y guiones. En una empresa nueva es el
   nombre que quieren usar: puede que todavía no exista (se crea en el paso 3).
3. **El nombre del sistema.** Una palabra corta, en minúsculas y sin espacios: será la carpeta `C:\<sistema>`.
   En una empresa que ya tiene Khala, ya está elegido: si la persona no lo sabe, que se lo pregunte a quien
   administra el sistema en su empresa.
4. **El correo de la empresa** de la persona, y **su nombre y apellido**.

Si es la computadora de una persona, avísale: para que funcione, quien administra el sistema en su empresa ya tuvo
que darle acceso e invitarla a la organización de GitHub. Si no está segura, sigue: el paso 4 lo dice.

## Paso 2 · Los programas

Revisa cuáles hay:

```powershell
node --version; git --version; gh --version
```

Hace falta Node 18 o superior, Git y GitHub CLI. Dile a la persona cuáles faltan, que los vas a instalar, que al
instalarlos se aceptan sus licencias de uso y que Windows puede abrir una ventana pidiendo permiso, a la que hay
que decirle que sí. Con su sí, instala solo los que falten:

```powershell
winget install --id OpenJS.NodeJS.LTS -e --source winget --accept-source-agreements --accept-package-agreements
```

```powershell
winget install --id Git.Git -e --source winget --accept-source-agreements --accept-package-agreements
```

```powershell
winget install --id GitHub.cli -e --source winget --accept-source-agreements --accept-package-agreements
```

Vuelve a revisar con la primera orden, con la línea del `$env:Path` delante.

- Si `winget` no existe, la persona instala «Instalador de aplicación» desde la tienda de Microsoft:
  <https://apps.microsoft.com/detail/9nblggh4nns1>. Si tampoco se puede, cada programa tiene su página:
  <https://nodejs.org>, <https://git-scm.com/download/win> y <https://cli.github.com>.
- Si después de instalar un programa la sesión sigue sin verlo, pídele a la persona que cierre la aplicación
  entera, la vuelva a abrir y pegue otra vez el mismo mensaje. La guía sigue desde donde quedó.

## Paso 3 · La cuenta de GitHub

**3.1 · ¿Hay cuenta?** Pregúntale a la persona si ya tiene una cuenta de GitHub.

- Si no tiene: la crea en <https://github.com/signup>, con su correo de la empresa. GitHub le manda un código a
  ese correo para comprobarlo. Espera a que termine.
- Si tiene: sigue.

**3.2 · Solo en el servidor: la organización.** Pregunta si la organización ya existe. Si no, la crea la persona
en <https://github.com/account/organizations/new?plan=free>. Lo que se llena: el nombre de la organización, un
correo de contacto y que pertenece a «My personal account». El paso de invitar a otras personas se puede
saltar. Es gratis. Si el nombre ya está tomado en GitHub, eligen otro y trabajas con ese desde aquí.

**3.3 · Solo en la computadora de una persona: la invitación.** Pregúntale si ya es miembro de la organización
de GitHub de la empresa. Si ya lo es, sigue. Si no, acepta la invitación en
`https://github.com/orgs/<organización>/invitation` (pon el nombre de la organización en el enlace). Si la
página dice que no hay invitación, falta que la invite quien administra el sistema. Se comprueba en el paso 3.5.

**3.4 · Conectar la cuenta en esta computadora.** Mira si ya está conectada:

```powershell
gh auth status --hostname github.com
```

Si no lo está, corre la orden que sigue **sin esperar a que termine** (en segundo plano, o leyendo su salida
mientras corre), porque se queda esperando a la persona.

En el servidor:

```powershell
gh auth login --hostname github.com --git-protocol https --web --scopes admin:org
```

En la computadora de una persona:

```powershell
gh auth login --hostname github.com --git-protocol https --web
```

La orden muestra un **código de un solo uso**, de la forma `XXXX-XXXX`, y lo deja copiado. Dile a la persona:

1. Abre <https://github.com/login/device> y entra con tu cuenta.
2. Escribe este código (enséñaselo).
3. En el servidor: si la pantalla muestra la organización con un botón «Grant», apriétalo antes de seguir.
4. Aprieta «Authorize github».

Espera a que la orden termine. Si tus herramientas no pueden correr una orden que se queda esperando, pídele a
la persona que la corra ella: tecla de Windows, escribe «PowerShell», Enter, pega la orden y sigue lo que diga.

Si la cuenta ya estaba conectada y es el servidor, hay que ampliar su permiso; se hace con el mismo código:

```powershell
gh auth refresh --hostname github.com --scopes admin:org
```

**3.5 · Que git use esa cuenta, y comprobar:**

```powershell
gh auth setup-git; gh api user --jq .login
```

Tiene que responder el usuario de la persona: enséñaselo y pregúntale si es la cuenta correcta. Si el navegador
tenía abierta otra cuenta, quedó conectada esa: se sale con `gh auth logout --hostname github.com` y se repite el
paso 3.4.

En la computadora de una persona, esta orden tiene que responder `active`. Si responde `pending`, falta aceptar
la invitación (paso 3.3); si da error, todavía no la invitaron:

```powershell
gh api user/memberships/orgs/<organización> --jq .state
```

En el servidor, esta otra tiene que responder `admin`:

```powershell
gh api user/memberships/orgs/<organización> --jq .role
```

Si no responde `admin`: o la organización no existe todavía (paso 3.2), o la cuenta no es su dueña, o falta
darle a GitHub CLI el acceso a la organización. Eso último lo hace la persona en
<https://github.com/settings/applications>, pestaña «Authorized OAuth Apps», «GitHub CLI», botón «Grant» junto
a la organización.

## Paso 4 · La orden única

Baja el instalador de Khala a una carpeta temporal:

```powershell
Remove-Item "$env:TEMP\khala-instalador" -Recurse -Force -ErrorAction SilentlyContinue; git clone --depth 1 https://github.com/pylon-lab/pylon-khala-instalador.git "$env:TEMP\khala-instalador"
```

Primero **simula**. No cambia nada: dice qué está bien, qué falta y qué haría. Para el servidor de una empresa
nueva lleva `--servidor`; para la computadora de una persona, no.

```powershell
node "$env:TEMP\khala-instalador\instalar.mjs" --servidor --organizacion <organización> --sistema <sistema> --raiz C:\<sistema> --correo <correo> --nombre "<Nombre Apellido>" --simular
```

`--raiz` fija dónde queda la instalación. Sin ella iría a la raíz del disco donde está parada la sesión, que
puede no ser `C:`.

Lee el informe. Cada renglón empieza con `bien`, `aviso`, `FALTA` o `haría`.

- Si hay un `FALTA`, explícaselo a la persona con sus palabras, resuélvanlo y simula de nuevo. Los más comunes:
  falta un programa (paso 2), falta conectar la cuenta o aceptar la invitación (paso 3), o a la persona no la
  dieron acceso todavía, que lo resuelve quien administra el sistema en su empresa.
- Si no hay ninguno, cuéntale a la persona en pocas líneas lo que se va a hacer y, con su sí, corre la misma
  orden **sin** `--simular`. Puede tardar varios minutos: dale tiempo y no la cortes. En la computadora de una
  persona, lo más lento es poner los paquetes en cada agente: unos diez segundos por agente.
- La simulación no lista los paquetes de cada agente; dice solo que los pondría.
- Córrela **una sola vez** de verdad. En la computadora de una persona, cada corrida arma un pedido de llaves
  nuevo, lo manda al servidor y deja inservible el anterior.

Si la orden termina con un `FALTA`, se puede repetir después de resolverlo: no duplica lo que ya hizo.

## Paso 5 · Lo que sigue en el servidor

La orden termina con «EL SERVIDOR DE … QUEDÓ INSTALADO» y una lista de lo que hace una persona. Acompáñala, de
uno en uno:

1. En la aplicación de Claude de esta computadora, en los ajustes de Code, apagar «Connect new sessions to
   Remote Control». Así ninguna sesión del servidor se ve desde otra computadora.
2. Que gobernanza y el cerebro de empresa queden a la vista en la aplicación, cada uno con su sesión, como dice
   el paso 6.4: en `C:\<sistema>\agentes\sistema-gobernanza` y en `C:\<sistema>\agentes\area-empresa`.
3. Mirar el panel, que dice qué falta: <http://localhost:4747>.
4. Desde ahí se sigue con gobernanza, en su sesión: los equipos y las personas, los demás agentes y las
   conexiones a las herramientas. Tu trabajo de instalar termina aquí.

Dos cosas que conviene dejarle dichas a esa persona:

- **Las llaves de cada persona salen solas.** Cuando una persona instala su computadora, su pedido de llaves
  llega a este servidor por GitHub y el motor lo atiende en un minuto, sin que nadie lo lleve. Solo entrega las
  llaves de la persona que tiene anotada esa cuenta de GitHub en el archivo de permisos.
- **Los archivos de trabajo** (videos, imágenes, PDF) no van a GitHub. Gobernanza anota qué Drive usa cada
  equipo, en la sección `drive` de su archivo de permisos, y después se reparte a los agentes con:

  ```powershell
  cd C:\<sistema>; node khala\arrancar.mjs archivos repartir
  ```

  Mientras no haya un Drive anotado, cada agente guarda en `C:\<sistema>\archivos`, solo en su computadora.

## Paso 6 · Lo que sigue en la computadora de una persona

**6.1 · Las llaves llegan solas.** La orden termina con un bloque «PEDIDO DE LLAVES» y, debajo, «El pedido ya
salió hacia el servidor». No hay que llevárselo a nadie. Dile a la persona que sus llaves están en camino y
corre esto, que espera el paquete y lo recibe. Suele tardar uno o dos minutos; espera hasta veinte:

```powershell
cd C:\<sistema>; node khala\arrancar.mjs instalar recibir --esperar
```

Guarda las llaves y las prueba, sin mostrarlas. Se corre una sola vez con éxito: al recibir, cierra el pedido.

- Si termina diciendo que falta entrar con Google, las llaves ya quedaron guardadas: sigue el paso 6.2.
- Si dice que el servidor cerró el pedido sin entregar, dice también por qué. Lo resuelve quien administra el
  sistema en su empresa; después se arma un pedido nuevo con `node khala\arrancar.mjs instalar pedir` y se espera
  otra vez.
- Si dice que el paquete no llegó a tiempo, el pedido sigue abierto: se puede esperar otra vez con la misma
  orden. Si pasa de nuevo, el servidor de la empresa puede estar apagado: que la persona avise.

**Solo si el pedido no pudo salir solo** (la orden lo dice con un aviso), se lleva a mano: la persona le manda
el bloque del pedido a quien administra el sistema, que le devuelve otro bloque, «PAQUETE DE LLAVES». Con el
texto que viene después de «paquete:», sin mostrarlo en la conversación:

```powershell
cd C:\<sistema>; node khala\arrancar.mjs instalar recibir --paquete "<texto de «paquete:»>"
```

**6.2 · La cuenta de Google.** Si el informe dice que falta entrar con Google, corre esto y dile a la persona
que entre con su cuenta de la empresa en la página que se abre. Tiene diez minutos:

```powershell
cd C:\<sistema>; node khala\arrancar.mjs google-entrar
```

Después comprueba la identidad. Tiene que responder «Bien», con el correo de la persona:

```powershell
cd C:\<sistema>; node khala\arrancar.mjs identidad ver
```

**6.3 · Los archivos de trabajo.** Lo que pesa (videos, imágenes, PDF) no va a GitHub: va a una carpeta aparte.
Mira qué pide esta computadora:

```powershell
cd C:\<sistema>; node khala\arrancar.mjs archivos ver
```

- Si dice que ningún agente tiene un Drive anotado, no hay nada que hacer: los archivos van a
  `C:\<sistema>\archivos`. Avísale a la persona que esa carpeta está solo en esta computadora.
- Si pide conectar un Drive, pregúntale a la persona si tiene Google Drive para escritorio abierto con la cuenta
  de ese equipo. Mira qué carpetas de Drive hay, enséñaselas y, con la que ella diga, conéctala:

  ```powershell
  cd C:\<sistema>; node khala\arrancar.mjs archivos buscar
  ```

  ```powershell
  cd C:\<sistema>; node khala\arrancar.mjs archivos conectar <equipo> --ruta "<carpeta de ese Drive>"
  ```

  Si no tiene Drive para escritorio, lo instala desde <https://www.google.com/drive/download/> y entra con la
  cuenta del equipo; mientras tanto sus agentes guardan en `C:\<sistema>\archivos`.

Dile a la persona, en una línea, dónde quedan sus archivos: cada agente tiene ahí tres carpetas,
`archivos-entrada` para dejarle cosas, `archivos originales` y `archivos-salida` para lo que produce.

**6.4 · Abrir los agentes.** Mira qué agentes le tocaron:

```powershell
Get-ChildItem C:\<sistema>\agentes -Directory | Select-Object -ExpandProperty Name
```

Cada agente tiene que quedar **a la vista en la aplicación**, en la columna de la izquierda, con su propia
sesión: así la persona lo encuentra y lo abre con un clic. Una carpeta aparece ahí solo cuando alguien abrió
una sesión en ella; bajarla no alcanza.

1. Enséñale la lista y pregúntale cuáles va a usar. Si son muchos, empieza por los de todos los días: los demás
   se abren después, desde esta misma conversación.
2. **Si tus herramientas pueden abrir una sesión nueva en otra carpeta** (en la aplicación de escritorio de
   Claude suele haber una para empezar sesiones), ábrele una a cada agente que elija, con su sí:
   - en la carpeta `C:\<sistema>\agentes\<agente>`;
   - con un título que diga qué agente es, por ejemplo «Área de finanzas»;
   - con un primer mensaje corto, para que el agente se presente y la persona vea que contesta: «Preséntate
     en dos líneas: quién eres y en qué me ayudas.».
   Si la aplicación le pide a la persona que confíe en la carpeta, ella lo acepta. La aplicación de Claude
   deja abrir unas diez por cada mensaje de la persona: abre esas y pídele que te escriba «sigue» para abrir
   las demás.
3. **Si no puedes abrirlas tú**, guíala para que lo haga ella, una por una: sesión nueva, elegir la carpeta
   `C:\<sistema>\agentes\<agente>` y escribirle cualquier cosa al agente.

Al final, pídele que mire la columna de la izquierda y confirme que ve cada agente.

## Paso 7 · Esta conversación queda como «Instalación»

Pídele a la persona que le ponga a esta conversación el nombre **Instalación** y que no la borre. Es el lugar
al que se vuelve para lo que sigue. Dile para qué sirve:

- **Una versión nueva de Khala.** Cuando la empresa aprueba una versión, el agente de cualquier sesión avisa y
  pregunta. También se puede poner al día desde aquí. Después hay que cerrar y volver a abrir las sesiones que
  estaban abiertas:

  ```powershell
  cd C:\<sistema>; node khala\arrancar.mjs actualizar al-dia
  ```

- **Ver cómo está la instalación:**

  ```powershell
  cd C:\<sistema>; node khala\arrancar.mjs actualizar ver
  ```

- **Una llave nueva** para la persona: se arma un pedido nuevo, que sale solo, y se espera como en el paso 6.1:

  ```powershell
  cd C:\<sistema>; node khala\arrancar.mjs instalar pedir
  ```

- **Un agente nuevo:** se repite el paso 4, sin `--simular`, y después el paso 6.1.
- **Conectar o cambiar un Drive:** el paso 6.3.
- **En el servidor,** los pedidos de llaves se atienden solos. Para ver qué haría con los que hay, o para
  atenderlos a mano si el motor está apagado:

  ```powershell
  cd C:\<sistema>; node khala\arrancar.mjs instalar atender --simular
  ```

  Y si un pedido llegó por otro medio, porque no pudo salir solo, se arma su paquete con el texto de «publica:»
  y se le devuelve a esa persona el bloque «PAQUETE DE LLAVES» que sale. El nombre de la persona es el que trae
  el pedido en «persona:»; antes se compara el «codigo:» con ella, por otro medio:

  ```powershell
  cd C:\<sistema>; node khala\arrancar.mjs instalar sobres <persona> --publica "<texto de «publica:» del pedido>"
  ```

## Al terminar

Dile a la persona, en pocas líneas: qué quedó instalado y dónde, qué hizo ella y qué falta todavía, si falta
algo. No des por hecho nada que no hayas comprobado.
