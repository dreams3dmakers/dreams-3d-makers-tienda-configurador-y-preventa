# Dreams 3D Makers: tienda, configurador y preventa

Versión de prueba, 30 de diciembre de 2026. **No está publicada ni lista para producción.** Los pagos se probaron con un simulador local, no con Stripe.

| Carpeta | Contenido |
|---|---|
| `public/` | Archivos del sitio: páginas, `shop-api.php` (compra), `shop-image.php` (fotos ligeras), `gestion.html` (panel) y `pedido.html` (seguimiento) |
| `tienda-privada/` | Código y reglas de la tienda. Va **fuera** de `public_html` |
| `migrations/` | Tablas nuevas y cómo quitarlas |
| `bin/` | Instalar, cargar catálogo, crear usuario del panel, tarea periódica y copias de seguridad |
| `dev/` | Entorno local: simulador de pagos |
| `tests/` | Funciones de ayuda para las pruebas |
| `docs/` | Instalación |

Empieza por `docs/INSTALACION.md`. Este repositorio no incluye los datos del catálogo (`tienda-privada/data/catalogo.json`), las copias de imágenes de `dev/fixtures/` ni las pruebas que dependen de ellos. Sin esos archivos, `bin/seed.php` y la tienda local no funcionan.

El código nuevo usa tablas propias (`d3_`) y no reemplaza `api.php`, `page.php` ni `payments.php`. Si `shop-api.php` falta o está cerrado, la tienda vuelve sola al pedido con cotización de hoy.
