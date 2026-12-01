# Marca — Movilmar (rebranding 2026)

## Logo oficial

Isotipo de dos piezas redondeadas superpuestas (azul y azul marino) y
logotipo «Movilmar» en itálica pesada: «Movil» en azul marino y «mar» en azul.

| Archivo                                             | Uso                                                 |
| --------------------------------------------------- | --------------------------------------------------- |
| `docs/brand/originales/`                            | Archivos originales entregados (raster)             |
| `docs/brand/movilmar-logo.svg`                      | Versión oficial apilada, vectorial                  |
| `docs/brand/movilmar-logo-horizontal.svg`           | Isotipo a la izquierda: headers, firmas             |
| `docs/brand/*-negativo.svg`                         | Sobre fondos oscuros (marino → blanco)              |
| `docs/brand/movilmar-isotipo.svg`                   | Ícono solo                                          |
| `src/components/brand/logo.tsx`                     | `<Logo />` (horizontal o `stacked`), `<LogoMark />` |
| `src/app/icon.svg`, `favicon.ico`, `apple-icon.png` | Ícono de pestaña y de pantalla de inicio            |
| `src/app/opengraph-image.png`                       | Vista previa al compartir (WhatsApp, redes)         |
| `public/brand/movilmar-logo-email.png`              | Encabezado de los correos                           |

Los SVG se obtuvieron vectorizando el archivo compacto oficial (difiere en
menos del 0,5 % de los píxeles, solo en bordes). La versión horizontal arma
las mismas piezas en otra disposición: confirmar con el comercio si tiene una
versión horizontal propia.

- En modo oscuro las piezas azul marino pasan a casi blanco (el marino no se
  ve sobre el fondo oscuro) y el azul se aclara.
- Tamaño mínimo: isotipo 16 px (favicon); logo horizontal 24 px de alto.
- No deformar, no cambiar los colores fuera de las variantes de arriba, no
  agregar sombras ni contornos.

## Color

| Token                     | Uso                               | Claro                 | Oscuro                 |
| ------------------------- | --------------------------------- | --------------------- | ---------------------- |
| `primary` (Azul Movilmar) | Logo, acciones principales, links | `#005ae6`             | `oklch(0.68 0.17 258)` |
| `logo-ink` (Azul marino)  | Piezas oscuras del logo           | `#062a6f`             | casi blanco            |
| `sale` (Oferta)           | **Solo** precios promocionales    | `oklch(0.60 0.20 30)` | `oklch(0.70 0.17 32)`  |
| `background`              | Fondo                             | blanco azulado        | azul marino profundo   |

El modo oscuro usa azul marino en lugar de negro puro, para que la marca
siga siendo reconocible. El tema sigue la preferencia del sistema y se
puede cambiar manualmente.

## Tipografía

- Títulos y marca: **Sora** (geométrica, muy legible en tamaños grandes).
- Texto e interfaz: **Inter** (alta legibilidad en pantallas chicas).

## Tono

Español rioplatense, cercano y directo ("Comprá", "Retirá"). Sin
tecnicismos en la tienda.
