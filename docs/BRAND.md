# Marca — Movilmar (rebranding 2026)

## Concepto

"Movil" (tecnología, movimiento) + "mar" (fluidez, cercanía con el puerto
de Buenos Aires). El isotipo es una **M** sobre una **ola**: tecnología que
fluye.

## Logo

- Isotipo: cuadrado redondeado azul con la M en blanco y una ola en cian.
- Logotipo: "Movilmar" en **Sora ExtraBold**, en azul Movilmar.
- Componente: `src/components/brand/logo.tsx` (`<Logo />`, `<LogoMark />`).
- Tamaño mínimo del isotipo: 24 px.

## Color

| Token                     | Uso                                  | Claro                  | Oscuro                 |
| ------------------------- | ------------------------------------ | ---------------------- | ---------------------- |
| `primary` (Azul Movilmar) | Marca, acciones principales, links   | `oklch(0.52 0.22 262)` | `oklch(0.68 0.17 258)` |
| `brand-tide` (Marea)      | Detalle de la ola, acentos puntuales | `oklch(0.76 0.13 212)` | `oklch(0.80 0.12 210)` |
| `sale` (Oferta)           | **Solo** precios promocionales       | `oklch(0.60 0.20 30)`  | `oklch(0.70 0.17 32)`  |
| `background`              | Fondo                                | blanco azulado         | azul marino profundo   |

El modo oscuro usa azul marino en lugar de negro puro, para que la marca
siga siendo reconocible. El tema sigue la preferencia del sistema y se
puede cambiar manualmente.

## Tipografía

- Títulos y marca: **Sora** (geométrica, muy legible en tamaños grandes).
- Texto e interfaz: **Inter** (alta legibilidad en pantallas chicas).

## Tono

Español rioplatense, cercano y directo ("Comprá", "Retirá"). Sin
tecnicismos en la tienda.
