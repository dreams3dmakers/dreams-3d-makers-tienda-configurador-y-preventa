#!/bin/bash
# Starts the local store on http://127.0.0.1:8010 (needs PHP 8.3 and MariaDB; see docs/INSTALACION.md)
cd "$(dirname "$0")/.." || exit 1
export D3_CONFIG="$PWD/dev/config.php" PHP_CLI_SERVER_WORKERS=12
mkdir -p dev/state
[ -n "$STRIPE_MOCK" ] && setsid "$STRIPE_MOCK" -http-port 8012 >dev/state/mock-server.log 2>&1 &
setsid php -S 127.0.0.1:8011 dev/stripe-sim.php >dev/state/stripe.log 2>&1 &
setsid php -d sendmail_path="$PWD/dev/sendmail.sh" -d upload_max_filesize=4M -S 127.0.0.1:8010 dev/router.php >dev/state/web.log 2>&1 &
sleep 1; echo "http://127.0.0.1:8010"
