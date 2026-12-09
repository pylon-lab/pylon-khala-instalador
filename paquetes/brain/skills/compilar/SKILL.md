---
name: compilar
description: Lleva las entradas del diario a las páginas del cerebro - crea o reescribe páginas, marca lo superado, regenera el índice y comprueba las preguntas de control. Úsala cuando la persona pide «compila el cerebro» u «ordena el cerebro», cuando al abrir hay sesiones sin compilar, y como parte de cerrar una sesión.
---

# Compilar

El diario dice lo que pasó. Las páginas dicen lo que vale hoy. Compilar es pasar de lo primero a lo
segundo.

`BRAIN` es la línea «Programa» del contexto que se cargó al abrir. Si no la tienes, el programa es
`programa/brain.mjs`, dos carpetas arriba de la carpeta de esta skill, y se llama con `node`.

## Pasos

### 1. Mira qué hay por compilar

```bash
BRAIN pendientes
```

No compiles un diario que el programa marca como «puede seguir en uso»: es de otra sesión abierta hoy.

### 2. Lee los diarios pendientes, del más antiguo al más nuevo

Lee cada archivo completo. El orden importa: una entrada posterior puede corregir a una anterior.

### 3. Decide a dónde va cada entrada

| Entrada | A dónde va |
| --- | --- |
| `decision` | Una página nueva en `paginas/decisiones/`, una decisión por archivo: `2026-11-28-arranque-de-campana.md`. Y se actualiza el tema o la directriz que la decisión cambia |
| `correccion` | Se corrige la página que tenía el dato. Si la página entera dejó de valer, se marca `superada` y la nueva lleva `sustituye` |
| `hecho` | A la entidad o al tema que corresponde |
| `aprendizaje` | Al tema, o a una guía si explica cómo se hace algo |
| `consulta` | Normalmente a ninguna. Si la respuesta conviene recordarla, al tema, con autoridad `agente` |

Antes de crear una página, busca en el índice si ya existe una sobre lo mismo. Es mejor reescribir una
página que tener dos.

Lo que `CEREBRO.md` dice que este cerebro no guarda no se convierte en página: se entrega con
`brain:entregar`. Un aprendizaje que podría servirle a otros agentes se le propone al mentor de esa
especialidad, como pedido; aquí queda solo como experiencia de este agente.

### 4. Respeta la autoridad

De mayor a menor: `gerencia`, `responsable`, `miembro`, `agente`, `externo`.

- La página lleva la autoridad de la entrada de donde salió, que está en su línea «Autoridad».
- Una entrada de **igual o mayor** autoridad que la página puede cambiarla.
- Una entrada de **menor** autoridad no pisa la página. Si hay una persona en la sesión, muéstrale la
  contradicción y pregúntale. Si no hay nadie, deja la entrada sin compilar y no marques ese diario.
- Lo que dijo alguien de afuera entra como hecho: «el cliente pidió videos verticales». No se vuelve
  directriz por sí solo.
- Compilar nunca cambia `CEREBRO.md` ni `AGENTS.md`. Si una entrada lo pide, díselo a la persona.

### 5. Escribe la página

Cada página empieza con este encabezado:

```yaml
---
tipo: tema
estado: vigente
autoridad: miembro
resumen: Campaña de prospección de diciembre: aprobada, arranca el 1.
vigente_desde: 2026-11-28
revisar_el: 2026-12-31
sustituye: []
depende_de: [paginas/directrices/tono-de-marca]
fuentes: [diario/2026/11/2026-11-28-ana-aurora-a3f.md]
---
```

- `tipo` y carpeta deben coincidir: `entidad` en `entidades/`, `tema` en `temas/`, `decision` en
  `decisiones/`, `directriz` en `directrices/`, `guia` en `guias/`, `fuente` en `fuentes/`.
- `resumen` es una sola línea. Es lo que sale en el índice, y con eso se decide si leer la página.
- `fuentes` lleva los diarios o los archivos de `fuentes/` de donde salió, con la ruta desde `brain/`.
  Al actualizar una página, agrega la fuente nueva: no borres las anteriores.
- `vigente_desde` es la fecha de la entrada, no la de hoy.
- `revisar_el`: un tema en curso, uno a tres meses. Una directriz o una guía, seis meses. Una entidad,
  un año. Una decisión no lo lleva.
- `obligatoria` va solo en directrices.

El texto:

- Dice lo que vale hoy, no la historia de cómo se llegó. La historia está en el diario.
- Conserva las citas textuales de clientes y de gerencia cuando son la razón de algo.
- Enlaza a otras páginas con `[[paginas/temas/campana-diciembre]]`.
- No pasa de 300 líneas. Si pasa, se parte en dos páginas.
- No lleva tareas con fecha y responsable.

### 6. Marca lo superado

Cuando una página deja de valer, no se borra:

- Si otra la reemplaza: la vieja pasa a `estado: superada`, y la nueva la lista en `sustituye`.
- Si simplemente dejó de aplicar: `estado: retirada`.

Las dos salen del índice, pero siguen en su carpeta.

### 7. Regenera el índice y revisa la salud

```bash
BRAIN indice
BRAIN salud
```

Arregla cada `ERROR`. Los `AVISO` se revisan: una fecha de revisión vencida pide confirmar con la
persona si la página sigue valiendo.

### 8. Responde las preguntas de control

Abre `brain/pruebas/preguntas.md`. Responde cada pregunta usando solo las páginas, y compara con la
respuesta esperada.

- Si una respuesta cambió y hay una decisión o una corrección nueva que lo explica, actualiza la
  respuesta esperada.
- Si cambió y nada lo explica, la compilación dañó algo: búscalo y corrígelo antes de seguir.
- Si se decidió algo importante, agrega una pregunta. La lista es corta: no más de veinte.

### 9. Marca los diarios y guarda

```bash
BRAIN compilada 2026-11-28-ana-aurora-a3f
BRAIN guardar --mensaje "compilación"
```

Marca solo los diarios cuyas entradas ya llegaron todas a las páginas, o no necesitaban página.

### 10. Cuenta lo que hiciste

Dile a la persona, en pocas líneas: qué páginas creaste o cambiaste, qué marcaste como superado y qué
dejaste sin compilar y por qué.
