<?php
// Local payment simulator. It copies the part of Stripe the store uses; it is NOT Stripe's own test mode.
// Request shapes are also checked by stripe-mock (Stripe's official mock) when it runs on port 8012.
$dir = __DIR__ . '/state/stripe'; @mkdir($dir, 0777, true);
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH); $post = $_SERVER['REQUEST_METHOD'] === 'POST';
$lock = fopen("$dir/lock", 'c'); flock($lock, LOCK_EX);
$load = fn($id) => is_file($f = "$dir/" . basename($id)) ? json_decode(file_get_contents($f), true) : null;
$save = fn($o) => file_put_contents("$dir/" . $o['id'], json_encode($o));
$reply = function ($data, $status = 200) { http_response_code($status); header('Content-Type: application/json'); echo json_encode($data); exit; };
$error = fn($m, $s = 400) => $reply(['error' => ['message' => $m]], $s);
$flag = fn($n) => is_file(__DIR__ . "/state/$n");
$event = function ($type, $object) use ($lock, $flag) {
    if ($flag('webhook-off')) return;
    $body = json_encode(['id' => 'evt_' . bin2hex(random_bytes(12)), 'object' => 'event', 'type' => $type, 'livemode' => false, 'data' => ['object' => $object]]);
    flock($lock, LOCK_UN);
    for ($i = 0; $i < ($flag('webhook-twice') ? 2 : 1); $i++) {
        $t = time();
        $c = curl_init((getenv('D3_SITE') ?: 'http://127.0.0.1:8010') . '/shop-api.php?a=webhook');
        curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20, CURLOPT_PROXY => '',
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', "Stripe-Signature: t=$t,v1=" . hash_hmac('sha256', "$t.$body", 'whsec_local')]]);
        curl_exec($c); file_put_contents(__DIR__ . '/state/webhooks.log', $type . ' ' . curl_getinfo($c, CURLINFO_RESPONSE_CODE) . "\n", FILE_APPEND);
    }
};
if (str_starts_with($path, '/v1/')) {
    if ($flag('stripe-down')) $error('The service is down', 503);
    if (($_SERVER['HTTP_AUTHORIZATION'] ?? '') !== 'Bearer sk_test_local') $error('Invalid API key', 401);
    $raw = file_get_contents('php://input');
    if ($post) {
        $c = curl_init("http://127.0.0.1:8012$path");
        curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $raw, CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => ['Authorization: Bearer sk_test_123'], CURLOPT_PROXY => '']);
        $mock = curl_exec($c); $status = curl_getinfo($c, CURLINFO_RESPONSE_CODE);
        file_put_contents(__DIR__ . '/state/mock.log', "$path $status\n", FILE_APPEND);
        if ($status >= 400) $reply(json_decode($mock, true), 400);
    }
    $key = isset($_SERVER['HTTP_IDEMPOTENCY_KEY']) ? 'idem-' . hash('sha256', $_SERVER['HTTP_IDEMPOTENCY_KEY']) : null;
    if ($post && $key && ($old = $load($key))) { if ($old['raw'] !== $raw) $error('Keys for idempotent requests can only be used with the same parameters'); $reply($load($old['of'])); }
    if ($post && $path === '/v1/coupons') $o = ['id' => 'co_' . bin2hex(random_bytes(6)), 'amount_off' => (int) $_POST['amount_off']];
    elseif ($post && $path === '/v1/checkout/sessions') {
        if ($_POST['expires_at'] < time() + 1800 || $_POST['expires_at'] > time() + 86400) $error('expires_at must be between 30 minutes and 24 hours');
        $sum = 0; foreach ($_POST['line_items'] as $l) $sum += $l['quantity'] * $l['price_data']['unit_amount'];
        if (isset($_POST['discounts'])) $sum -= $load($_POST['discounts'][0]['coupon'])['amount_off'];
        if ($sum < 50) $error('Amount too small');
        $id = 'cs_test_' . bin2hex(random_bytes(16));
        $o = ['id' => $id, 'object' => 'checkout.session', 'status' => 'open', 'payment_status' => 'unpaid', 'amount_total' => $sum, 'currency' => 'usd', 'livemode' => false, 'payment_intent' => null,
            'metadata' => $_POST['metadata'], 'url' => 'http://127.0.0.1:8011/pay/' . $id, 'success_url' => $_POST['success_url'], 'cancel_url' => $_POST['cancel_url'], 'expires_at' => (int) $_POST['expires_at'], 'items' => $_POST['line_items']];
    } elseif (preg_match('#^/v1/checkout/sessions/(cs_\w+)(/expire)?$#', $path, $m)) {
        $o = $load($m[1]) ?? $error('No such session', 404);
        if (!isset($m[2])) $reply($o);
        if ($o['status'] !== 'open') $error('Only open sessions can be expired');
        $o['status'] = 'expired'; $save($o); $reply($o);
    } else $error('Unknown path', 404);
    $save($o); if ($key) file_put_contents("$dir/$key", json_encode(['raw' => $raw, 'of' => $o['id']]));
    $reply($o);
}
if (preg_match('#^/pay/(cs_\w+)$#', $path, $m) && ($o = $load($m[1]))) {
    $message = '';
    if ($o['status'] !== 'open') $message = 'This payment page is closed.';
    elseif ($post) {
        $declines = ['4000000000000002' => ['generic_decline', 'Your card was declined.'], '4000000000009995' => ['insufficient_funds', 'Your card has insufficient funds.'], '4000000000000069' => ['expired_card', 'Your card has expired.']];
        $card = preg_replace('/\D/', '', $_POST['card'] ?? '');
        if (isset($declines[$card])) { $message = $declines[$card][1]; $event('payment_intent.payment_failed', ['id' => 'pi_x', 'last_payment_error' => ['code' => 'card_declined', 'decline_code' => $declines[$card][0]]]); }
        elseif ($card === '4242424242424242') {
            $o['status'] = 'complete'; $o['payment_status'] = 'paid'; $o['payment_intent'] = 'pi_' . bin2hex(random_bytes(12)); $save($o);
            $event('checkout.session.completed', $o);
            header('Location: ' . $o['success_url'], true, 303); exit;
        } else $message = 'Use a test card.';
    }
    header('Content-Type: text/html; charset=utf-8'); $h = 'htmlspecialchars';
    echo '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Payment simulator</title><body style="font:18px system-ui;max-width:460px;margin:40px auto;padding:0 16px"><p style="background:#ffe08a;padding:10px"><b>Local payment simulator.</b> Not Stripe. No money moves.</p><h1>$' . number_format($o['amount_total'] / 100, 2) . '</h1><ul>';
    foreach ($o['items'] as $l) echo '<li>' . $l['quantity'] . ' × ' . $h($l['price_data']['product_data']['name']) . '</li>';
    echo '</ul><form method="post"><label>Card number<br><input name="card" inputmode="numeric" style="font:inherit;padding:10px;width:100%;box-sizing:border-box"></label><p role="alert" style="color:#b00020">' . $h($message) . '</p><button style="font:inherit;padding:12px 24px">Pay</button> <a href="' . $h($o['cancel_url']) . '">Go back</a></form></html>';
    exit;
}
$error('Not found', 404);
