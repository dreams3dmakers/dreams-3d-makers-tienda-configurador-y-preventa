<?php
declare(strict_types=1);
// Every 5 minutes: closes unpaid orders, releases their stock and sends pending emails.
if (PHP_SAPI !== 'cli') exit(1);
$shop = require dirname(__DIR__) . '/tienda-privada/boot.php';
$minutes = max(0, (int) ($argv[1] ?? 40));
$closed = 0;
foreach ($shop->rows("SELECT * FROM d3_orders WHERE payment = 'pending' AND created_at <= ? ORDER BY id LIMIT 100", [gmdate('Y-m-d H:i:s', time() - $minutes * 60)]) as $order) {
    try { $closed += $shop->abandon($order, 'Not paid in time; stock released') === 'expired' ? 1 : 0; }
    catch (Fail $e) { fwrite(STDERR, $order['number'] . ': ' . $e->reason . "\n"); }
}
$sent = $shop->sendEmails();
$shop->run('DELETE FROM d3_rate WHERE until_at < ?', [Shop::now()]);
echo "closed $closed, emails $sent\n";
