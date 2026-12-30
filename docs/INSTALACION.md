# Instalación

## Dependencias
- PHP 8.1 o más nuevo con `pdo_mysql`, `curl`, `mbstring`, `sodium` y `gd` con WebP. Probado en PHP 8.3.
- MySQL 8 o MariaDB 10.5 o más nuevo. Probado solo en MariaDB 10.11.
- Solo para las pruebas: Node 22, Playwright y, si quieres revisar accesibilidad, `axe-core` 4.
- El sitio no usa paquetes de terceros en producción.

## En tu computadora
```bash
mysql -uroot -e "CREATE DATABASE d3_test CHARACTER SET utf8mb4; CREATE USER 'd3'@'127.0.0.1' IDENTIFIED BY 'local-only'; GRANT ALL ON d3_test.* TO 'd3'@'127.0.0.1'"
export D3_CONFIG=$PWD/dev/config.php      # la base de datos local usa el puerto 3307; cámbialo ahí si hace falta
php bin/migrate.php up
php bin/seed.php
D3_PASSWORD='una-clave-de-12-o-mas' php bin/admin.php tu@correo.com
./dev/start.sh                            # abre http://127.0.0.1:8010
```
Panel: `/gestion.html`. Tarjeta que aprueba: `4242 4242 4242 4242`. Tarjetas que rechazan: `4000 0000 0000 0002` y `4000 0000 0000 9995`. Los correos quedan en `dev/state/mail/` y no se envían.

`STRIPE_MOCK=/ruta/stripe-mock ./dev/start.sh` revisa además el formato de cada llamada con el programa oficial de Stripe. Sin él, el simulador rechaza los pagos.

## Sitio de pruebas en Hostinger, con las claves de prueba de Stripe
1. Haz y comprueba la copia de seguridad (`bin/backup.sh`).
2. Crea un subdominio y una base de datos **nuevos**, separados de la tienda.
3. Sube `public/` a la carpeta pública del subdominio, y `tienda-privada/`, `bin/` y `migrations/` un nivel arriba. No subas `dev/` ni `tests/`.
4. Copia `tienda-privada/config.example.php` como `config.php`, con permisos 600. Usa `mode` = `test`, una clave `sk_test_` y `preview_drafts` = `true`.
5. Ejecuta `migrate.php up`, `seed.php` y `admin.php`.
6. En Stripe, en modo de prueba, crea un webhook hacia `https://SUBDOMINIO/shop-api.php?a=webhook` con estos eventos: `checkout.session.completed`, `checkout.session.expired`, `payment_intent.payment_failed` y `charge.refunded`. Guarda su secreto en `config.php`.
7. Programa `php bin/cron.php` cada 5 minutos.
8. Protege el subdominio con contraseña, sin bloquear la dirección del webhook.

El subdominio necesita también el `api.php` y el `page.php` actuales, porque el catálogo y las fotos salen de ahí.

## Producción
Solo con tu autorización expresa. En modo `live` la compra queda cerrada hasta que `approved.tax` sea `true`, y el envío queda cerrado hasta que `approved.shipping` sea `true`. Los borradores nunca se muestran.
