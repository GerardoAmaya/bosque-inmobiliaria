# Bosque Alto

Sitio de venta para un residencial de casas en Santa Tecla, El Salvador. Muestra una calle fotorrealista que se mueve, maquetas 3D que se recorren espacio por espacio y un asesor con IA que calcula qué casa puedes pagar.

**[Ver el sitio →](https://bosque-inmobiliaria.vercel.app)**

![Portada: intro aérea y calle en movimiento](docs/media/hero.webp)

> Proyecto de portafolio. La marca, el inventario y los precios son ficticios. Español e inglés (`/es`, `/en`).

## Lo destacado

**De la calle a la maqueta, sin cortes.** Al tocar una casa, la cámara vuela hacia ella y el techo se levanta. El último cuadro del video coincide con la maqueta 3D, que toma el control.

![Entrar a una casa](docs/media/enter-house.webp)

**Dos plantas de verdad.** En la Maquilishuat, la planta alta se levanta para mostrar la baja. El plano 2D pone ambas lado a lado, con medidas.

| Cambio de piso | Plano 2D con cotas |
|---|---|
| ![Cambio de piso](docs/media/floors.webp) | ![Plano 2D](docs/media/plan.png) |

**Landing en 3D en vivo.** Las maquetas giran y se arrastran, y las 48 casas del residencial se levantan con el scroll, coloreadas según su disponibilidad.

| Modelos | Disponibilidad |
|---|---|
| ![Modelos en 3D](docs/media/landing-models.webp) | ![Plano del residencial](docs/media/site-plan.webp) |

**Asesor IA.** Claude, con herramientas deterministas, busca casas y calcula la cuota y la capacidad de compra según tu salario y tu prima. Responde en el idioma del sitio.

**Pensado también para celular.** La calle se muestra en una banda con las tres casas tocables, el vuelo de entrada tiene su propio video vertical y el visor usa una hoja deslizable para que la maqueta ocupe la pantalla. Los videos y maquetas se descargan por etapas para no trabarse con datos móviles.

![Celular: portada, visor y modelos](docs/media/mobile.png)

## Cómo está hecho

- **Next.js 16** (App Router, i18n con `proxy.ts`) + TypeScript + Tailwind v4.
- **Escena 3D:** three.js + React Three Fiber + drei. Las maquetas se preparan y sus shaders se compilan antes del click, así la entrada no se traba.
- **Animación:** GSAP, Lenis y Motion. **Estado:** zustand.
- **Renders:** Blender 5 (Cycles) por script. La calle, la intro, los vuelos (horizontales y verticales para celular) y las fotos salen de `scripts/render/street.py` y se codifican con ffmpeg en varias resoluciones según la pantalla.
- **Asesor:** `@anthropic-ai/sdk` con streaming SSE y tool use. Tiene límite de uso, verificación de origen y topes de tamaño; ver [SECURITY.md](SECURITY.md).

## Correrlo

```bash
pnpm install
cp .env.example .env   # ANTHROPIC_API_KEY para el asesor
pnpm dev               # http://localhost:3000
```

| Comando | Para qué |
|---|---|
| `pnpm qa:regressions` | Pruebas de punta a punta en Chrome: transiciones, dos plantas, idioma |
| `pnpm qa:mobile` | Validación en celulares y tablet |
| `./scripts/render/all.sh` y `pnpm render:encode` | Regenerar los renders y videos (requiere Blender; tarda horas) |
| `pnpm qa:readme-media` | Regenerar las imágenes de este README |

Las maquetas son de su autor (CC BY) y el resto de recursos son CC0 (Poly Haven); ver `/es/creditos`.
