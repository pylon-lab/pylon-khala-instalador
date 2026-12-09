---
name: consultar
description: Le pregunta algo a otro agente y espera su respuesta en esta misma conversación. Úsala solo con una persona delante, cuando la persona dice «pregúntale a», «consúltale a», «qué dice el mentor de» o «pregúntale y después hazlo», o cuando la respuesta de otro agente frena lo que la persona te pidió y leer su cerebro no alcanza. Nunca desde una rutina ni desde un pedido del motor.
---

# Consultar a otro agente

La consulta abre al otro agente en su propia carpeta, con su cerebro y sus skills, solo para leer y
responder. Tú esperas su respuesta y sigues con lo que te pidió la persona. Decidido el 8-dic-2026.

## Antes de consultar

1. **¿Basta con leer?** Si el otro agente está en tu lista de lectura y su cerebro tiene la respuesta en
   una página, léela tú: es más rápido y no gasta otra sesión. Consulta cuando hace falta su criterio,
   sus skills o juntar varias páginas suyas.
2. **¿Hay una persona delante?** Si estás corriendo una rutina o un pedido del motor, no consultes: déjale
   un mensaje con `brain:entregar`. El programa también lo rechaza.
3. **¿A quién?** Si no sabes qué agente lleva el tema, mira el directorio de agentes:
   `../area-empresa/brain/paginas/guias/directorio-de-agentes.md`.

## Cómo se consulta

```bash
node "${CLAUDE_PLUGIN_ROOT}/programa/consultar.mjs" --a mentor-pauta --pregunta "La marca Uno quiere una campaña de prospección en Meta para enero. ¿Cuál es el método vigente y qué datos necesitas de la marca?"
```

- **La pregunta tiene que entenderse sola.** El otro agente no ve esta conversación: di de qué marca,
  proyecto o fecha hablas, y qué necesitas exactamente.
- Puede tardar uno o dos minutos. Díselo a la persona antes de consultar.
- El tope es de cinco minutos; con `--minutos 10` espera más, hasta quince.

## Qué puede responder y qué no

- El otro agente solo lee y responde. No anota nada, no cambia su cerebro, no le escribe a nadie y no
  consulta a un tercero.
- Si su respuesta dice que algo debe decidirlo una persona, no lo des por decidido.
- Si lo que hace falta es que el otro **cambie** algo de su cerebro, eso no es una consulta: déjale un
  pedido con `brain:entregar`.

## Si el programa no deja consultar

| Lo que dice | Qué haces |
| --- | --- |
| No está en tu lista `puede_consultar` | Díselo a la persona. Esa lista la cambia gobernanza con gerencia. Mientras, déjale un mensaje |
| No está en esta computadora | La persona no puede leer a ese agente, o no lo bajó. Déjale un mensaje: lo reparte el servidor |
| Estás corriendo una rutina o un pedido del motor | No hay persona delante. Déjale un mensaje |
| Esta sesión es una consulta | Te están consultando a ti: responde con lo que sabes y di a quién más habría que preguntarle |

## Después de consultar

1. Usa la respuesta para lo que te pidió la persona, y dile de quién es cada parte.
2. Anota la consulta en tu diario con `brain:anotar --tipo consulta --dijo agente --fuente <agente>`: la
   pregunta y lo que respondió, literal en lo importante.
