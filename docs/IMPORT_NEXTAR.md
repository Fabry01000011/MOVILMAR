# Importar el catálogo desde NEX (Nextar)

El sistema anterior del local exporta `Productos.xls`. El conversor
`scripts/import/nextar_productos.py` lo transforma en el CSV de
**Panel → Importar** (con vista previa y validación antes de guardar).

```bash
pip install xlrd
python3 scripts/import/nextar_productos.py Productos.xls productos.csv --report informe.md
```

Las exportaciones del cliente **no se suben al repositorio** (`*.xls`,
`*.xlsx` y `*.csv` de datos están en `.gitignore`).

## Qué hace con cada columna

| NEX                                                 | Tienda                   | Notas                                                                 |
| --------------------------------------------------- | ------------------------ | --------------------------------------------------------------------- |
| Nombre                                              | producto                 | Se limpian espacios y símbolos sueltos al inicio                      |
| Código                                              | sku                      | Texto, conserva los ceros a la izquierda. Es la clave para reimportar |
| Precio                                              | precio                   | Pesos enteros                                                         |
| Disponible                                          | stock                    | Stock menos lo ya comprometido en pedidos de NEX; negativos → 0       |
| Categoría / Subcategoría                            | categoria / subcategoria | Dos niveles, como en NEX                                              |
| Marca                                               | marca                    | «Genérico» y «Made in China» quedan vacías                            |
| Estado                                              | —                        | Solo se importan los activos                                          |
| Proveedor, Ubicación, Comisión, Stock mín/máx, etc. | —                        | Datos internos: no se publican                                        |

No se importan: servicios (mano de obra, actualizaciones, cargas virtuales)
ni productos sin precio (el informe los lista para cargarles precio).
Productos que necesitan una decisión antes de venderse online (por ejemplo,
líquidos para cigarrillos electrónicos, que requieren registro ANMAT) entran
sin publicar. Las listas están al inicio del script.

Productos con el mismo nombre (misma URL) son el mismo artículo cargado dos
veces en NEX (confirmado por el dueño): se importa solo el de **código más
alto**, que es el más reciente, con su precio y stock. El informe lista los
descartados y marca con ⚠ cuando el descartado tenía más stock, para revisar
el conteo.

## Reimportar (stock y precios frescos)

Importar de nuevo el mismo archivo actualiza por código: precio, categoría y
stock (registrado como conteo físico, auditable). No duplica ni borra.
Exportar de NEX y reimportar **justo antes del lanzamiento**.

Después del lanzamiento, el stock vive en la tienda online: una reimportación
desde NEX pisaría las ventas online que NEX no conoce. Si el local sigue
usando NEX, acordar cuál es el sistema de stock (ver `BUSINESS_RULES.md`).

## Límites

- Hasta 3000 filas por archivo. Una importación de ~1000 productos tarda
  alrededor de 1 s en una base local; Supabase corta a los 8 s por consulta,
  así que hay margen. Si alguna vez falla por tiempo, dividir el archivo.
- NEX no exporta fotos: se suben desde el panel, producto por producto.

## Clientes

`Clientes.xls` **no se importa**: la tienda no tiene alta manual de clientes
(se crean al comprar o registrarse), el archivo casi no tiene correos y cargar
datos personales sin consentimiento choca con la Ley 25.326.
