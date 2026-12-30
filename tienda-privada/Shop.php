<?php
declare(strict_types=1);

/** An error the customer can see. The page translates the code. */
final class Fail extends RuntimeException {
    public function __construct(public string $reason, public int $http = 400, public array $extra = []) { parent::__construct($reason); }
}

/** Store rules: catalog, options, prices, stock, orders, payments and emails. */
final class Shop {
    public PDO $db;
    public Stripe $stripe;
    private array $settings;

    public function __construct(public array $config) {
        $this->db = new PDO($config['db']['dsn'], $config['db']['user'], $config['db']['pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
        // READ COMMITTED: a stock update always sees the latest committed amount.
        $this->db->exec("SET time_zone = '+00:00', sql_mode = 'STRICT_ALL_TABLES'");
        $this->db->exec('SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED');
        $this->stripe = new Stripe($config['stripe']);
        if ($this->live() === str_starts_with($config['stripe']['key'], 'sk_test_')) throw new LogicException('Stripe key and mode do not match');
    }

    // ---- Small helpers ----
    public function run(string $sql, array $values = []): PDOStatement { $q = $this->db->prepare($sql); $q->execute($values); return $q; }
    public function row(string $sql, array $values = []): ?array { return $this->run($sql, $values)->fetch() ?: null; }
    public function rows(string $sql, array $values = []): array { return $this->run($sql, $values)->fetchAll(); }
    public function live(): bool { return $this->config['mode'] === 'live'; }
    public static function now(): string { return gmdate('Y-m-d H:i:s'); }
    public function setting(string $key): array {
        $this->settings ??= array_map(fn($v) => json_decode($v, true), $this->run('SELECT k, v FROM d3_settings')->fetchAll(PDO::FETCH_KEY_PAIR));
        return $this->settings[$key] ?? [];
    }
    /** Runs the work in a transaction and repeats it when two customers block each other. */
    public function atomic(callable $work): mixed {
        for ($attempt = 1; ; $attempt++) {
            $this->db->beginTransaction();
            try { $result = $work(); $this->db->commit(); return $result; }
            catch (Throwable $e) {
                if ($this->db->inTransaction()) $this->db->rollBack();
                $retry = $e instanceof PDOException && in_array($e->errorInfo[1] ?? 0, [1213, 1205], true);
                if (!$retry || $attempt >= 5) throw $e;
                usleep(random_int(10, 60) * 1000 * $attempt);
            }
        }
    }
    /** Payment online stays off in live mode until taxes are approved. Shipping has its own approval. */
    public function open(): bool { return !$this->live() || $this->config['approved']['tax']; }
    public function shippingOpen(): bool { return ($this->setting('shipping')['enabled'] ?? false) && (!$this->live() || $this->config['approved']['shipping']); }

    // ---- Catalog ----
    private function statuses(): array { return !$this->live() && $this->config['preview_drafts'] ? ['active', 'draft'] : ['active']; }
    public function catalog(): array {
        $materials = $this->run('SELECT sku, stock FROM d3_materials')->fetchAll(PDO::FETCH_KEY_PAIR);
        $needs = [];
        foreach ($this->rows('SELECT * FROM d3_product_materials') as $need) $needs[$need['slug']][$need['sku']] = $need['qty'];
        $products = []; $hidden = [];
        foreach ($this->rows('SELECT * FROM d3_products ORDER BY slug') as $p) {
            if (!in_array($p['status'], $this->statuses(), true)) { $hidden[] = $p['slug']; continue; }
            $available = $p['stock'];
            foreach ($needs[$p['slug']] ?? [] as $sku => $qty) $available = min($available ?? PHP_INT_MAX, intdiv($materials[$sku], $qty));
            $products[] = json_decode($p['data'], true) + ['slug' => $p['slug'], 'price' => $p['price_cents'], 'mode' => $p['mode'], 'draft' => $p['status'] === 'draft',
                'available' => $available, 'days' => $p['production_days'], 'spec' => json_decode($p['spec'], true)];
        }
        return ['open' => $this->open(), 'test' => !$this->live(), 'preview' => !$this->live() && $this->config['preview_drafts'], 'products' => $products, 'hidden' => $hidden,
            'colors' => $this->rows('SELECT id, en, es, hex FROM d3_colors WHERE available = 1 ORDER BY sort'), 'colorRules' => $this->setting('colors'),
            'shipping' => ['enabled' => $this->shippingOpen(), 'freeOver' => $this->setting('shipping')['free_over_cents'] ?? null, 'excluded' => $this->setting('shipping')['excluded_states'] ?? []],
            'season' => $this->setting('season')];
    }

    // ---- Customization ----
    public static function contrast(string $a, string $b): float {
        $light = function (string $hex): float {
            $sum = 0;
            foreach ([.2126, .7152, .0722] as $i => $weight) {
                $c = hexdec(substr($hex, 1 + $i * 2, 2)) / 255;
                $sum += $weight * ($c <= .04045 ? $c / 12.92 : (($c + .055) / 1.055) ** 2.4);
            }
            return $sum + .05;
        };
        [$x, $y] = [$light($a), $light($b)];
        return max($x, $y) / min($x, $y);
    }
    /** Accepts only the options this product has, and only combinations that can be printed. */
    public function options(array $spec, mixed $given): array {
        if (!is_array($given)) throw new Fail('options');
        $clean = [];
        $colors = null;
        $fields = $spec['fields'] ?? [];
        if (array_diff(array_keys($given), array_column($fields, 'id'))) throw new Fail('options');
        foreach ($fields as $field) {
            $id = $field['id'];
            $value = $given[$id] ?? '';
            if (!is_string($value)) throw new Fail('options', 400, ['field' => $id]);
            if ($field['type'] === 'text') {
                $value = trim(preg_replace('/\s+/u', ' ', $value) ?? '');
                // Letters of any alphabet the font can print, digits and a few signs. No emoji.
                if (mb_strlen($value) > $field['max'] || !preg_match('/^[\p{Latin}\p{M}0-9 .&\'’+!-]*$/u', $value)) throw new Fail('options', 400, ['field' => $id]);
            } elseif ($field['type'] === 'color') {
                $colors ??= array_column($this->rows('SELECT id, hex, available FROM d3_colors'), null, 'id');
                if ($value !== '' && (!($colors[$value]['available'] ?? 0) || in_array($value, $field['except'] ?? [], true))) throw new Fail('color', 409, ['field' => $id]);
            } elseif ($value !== '' && !in_array($value, array_column($field['options'], 0), true)) throw new Fail('options', 400, ['field' => $id]);
            if ($value === '' && ($field['required'] ?? true)) throw new Fail('options', 400, ['field' => $id]);
            if ($value !== '') $clean[$id] = $value;
        }
        $rules = $this->setting('colors');
        foreach ($spec['pairs'] ?? [] as [$under, $over]) {
            if (!isset($clean[$under], $clean[$over])) continue;
            if (in_array($clean[$over], $rules['base_only'] ?? [], true)
                || self::contrast($colors[$clean[$under]]['hex'], $colors[$clean[$over]]['hex']) < ($rules['min_contrast'] ?? 1.6)) throw new Fail('color_pair', 409, ['field' => $over]);
        }
        return $clean;
    }

    // ---- Prices ----
    public function readItems(mixed $items): array {
        if (!is_array($items) || !array_is_list($items) || !$items || count($items) > 40) throw new Fail('cart_changed', 409);
        $lines = [];
        foreach ($items as $item) {
            $count = $item['count'] ?? null;
            if (!is_array($item) || !is_string($item['slug'] ?? null) || !is_int($count) || $count < 1 || $count > 200) throw new Fail('invalid');
            $p = $this->row('SELECT * FROM d3_products WHERE slug = ?', [$item['slug']]);
            if (!$p || $p['mode'] !== 'cart' || !in_array($p['status'], $this->statuses(), true)) throw new Fail('cart_changed', 409, ['slug' => $item['slug']]);
            try { $options = $this->options(json_decode($p['spec'], true), $item['opts'] ?? []); }
            catch (Fail $e) { $e->extra['slug'] = $p['slug']; throw $e; }
            $lines[] = ['product' => $p, 'data' => json_decode($p['data'], true), 'count' => $count, 'opts' => $options, 'unit' => $p['price_cents']];
        }
        return $lines;
    }
    public function coupon(string $code, int $subtotal, bool $lock = false): array {
        $c = $this->row('SELECT * FROM d3_coupons WHERE code = ?' . ($lock ? ' FOR UPDATE' : ''), [strtoupper(trim($code))]);
        $now = self::now();
        if (!$c || !$c['active'] || ($c['starts_at'] && $c['starts_at'] > $now)) throw new Fail('coupon', 409);
        if ($c['ends_at'] && $c['ends_at'] < $now) throw new Fail('coupon_expired', 409);
        if ($c['max_uses'] !== null && $c['used'] >= $c['max_uses']) throw new Fail('coupon_used', 409);
        if ($subtotal < $c['min_cents']) throw new Fail('coupon_min', 409, ['min' => $c['min_cents']]);
        return $c + ['discount' => min($subtotal, $c['kind'] === 'percent' ? intdiv($subtotal * min(100, $c['value']) + 50, 100) : $c['value'])];
    }
    public function shipping(array $lines, int $paid): int {
        $s = $this->setting('shipping');
        if (!$this->shippingOpen()) throw new Fail('shipping_closed', 409);
        $grams = $s['package_g']; $volume = 0;
        foreach ($lines as $line) {
            $p = $line['product'];
            $grams += $p['weight_g'] * $line['count'];
            $volume += $p['len_mm'] * $p['wid_mm'] * $p['hei_mm'] / 1000 * $line['count'] * $s['packing_factor'];
        }
        $price = null;
        foreach ($s['tiers'] as $tier) if ($grams <= $tier['max_g'] && $volume <= $tier['max_cm3']) { $price = $tier['cents']; break; }
        if ($price === null) throw new Fail('shipping_quote', 409);
        if ($s['free_over_cents'] !== null && $paid >= $s['free_over_cents']) return 0;
        return $s['mode'] === 'flat' ? $s['flat_cents'] : $price;
    }
    public function tax(int $goods, int $shipping, string $state): int {
        $t = $this->setting('tax');
        if (!($t['enabled'] ?? false)) return 0;
        return intdiv(($goods + ($t['tax_shipping'] ? $shipping : 0)) * ($t['rates'][$state] ?? 0) + 5000, 10000);
    }
    private function workdays(int $time, int $days): int {
        $holidays = $this->setting('calendar')['closed'] ?? [];
        while ($days > 0) {
            $time += 86400;
            if ((int) gmdate('N', $time) < 6 && !in_array(gmdate('Y-m-d', $time), $holidays, true)) $days--;
        }
        return $time;
    }
    /** Estimated dates: production, plus carrier days when it ships. */
    public function dates(array $lines, string $delivery, ?int $from = null): array {
        $ready = $this->workdays($from ?? time() - 6 * 3600, max(array_map(fn($l) => $l['product']['production_days'], $lines)));
        if ($delivery === 'pickup') return [gmdate('Y-m-d', $ready), gmdate('Y-m-d', $this->workdays($ready, 1))];
        [$fast, $slow] = $this->setting('shipping')['transit_days'];
        return [gmdate('Y-m-d', $this->workdays($ready, $fast)), gmdate('Y-m-d', $this->workdays($ready, $slow))];
    }
    public function price(array $lines, string $coupon, string $delivery, string $state): array {
        $subtotal = array_sum(array_map(fn($l) => $l['unit'] * $l['count'], $lines));
        $discount = $coupon === '' ? 0 : $this->coupon($coupon, $subtotal)['discount'];
        $shipping = $delivery === 'shipping' ? $this->shipping($lines, $subtotal - $discount) : 0;
        $tax = $this->tax($subtotal - $discount, $shipping, $delivery === 'pickup' ? $this->setting('tax')['pickup_state'] ?? 'WI' : $state);
        [$from, $to] = $this->dates($lines, $delivery);
        $total = $subtotal - $discount + $shipping + $tax;
        if ($total < 50) throw new Fail('minimum', 409);
        return compact('subtotal', 'discount', 'shipping', 'tax', 'total') + ['etaFrom' => $from, 'etaTo' => $to];
    }

    // ---- Orders ----
    private function field(array $in, string $key, int $max, bool $required = true): string {
        $value = is_string($in[$key] ?? '') ? trim($in[$key] ?? '') : throw new Fail('invalid', 400, ['field' => $key]);
        if (($required && $value === '') || mb_strlen($value) > $max || !mb_check_encoding($value, 'UTF-8') || preg_match('/[\x00-\x09\x0B-\x1F\x7F]/', $value)
            || ($key !== 'notes' && str_contains($value, "\n"))) throw new Fail('invalid', 400, ['field' => $key]);
        return $value;
    }
    public const STATES = ['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'];
    public function state(string $state): string {
        if (!in_array($state, self::STATES, true) || in_array($state, $this->setting('shipping')['excluded_states'] ?? [], true)) throw new Fail('invalid', 400, ['field' => 'state']);
        return $state;
    }

    /** Saves the order, holds the stock and opens the payment page. Repeating the same request returns the same order. */
    public function checkout(array $in, ?int $previous = null): array {
        if (!$this->open()) throw new Fail('closed', 409);
        $key = is_string($in['key'] ?? null) && preg_match('/^[0-9a-f]{32}$/', $in['key']) ? $in['key'] : throw new Fail('invalid');
        $delivery = in_array($in['delivery'] ?? '', ['pickup', 'shipping'], true) ? $in['delivery'] : throw new Fail('invalid', 400, ['field' => 'delivery']);
        $lang = ($in['lang'] ?? '') === 'es' ? 'es' : 'en';
        $customer = ['name' => $this->field($in, 'name', 100), 'email' => strtolower($this->field($in, 'email', 190)), 'phone' => $this->field($in, 'phone', 24, false), 'notes' => $this->field($in, 'notes', 1200, false)];
        if (!filter_var($customer['email'], FILTER_VALIDATE_EMAIL)) throw new Fail('invalid', 400, ['field' => 'email']);
        $address = null;
        if ($delivery === 'shipping') {
            $address = ['line1' => $this->field($in, 'line1', 120), 'line2' => $this->field($in, 'line2', 80, false), 'city' => $this->field($in, 'city', 80),
                'state' => $this->state($this->field($in, 'state', 2)), 'zip' => $this->field($in, 'zip', 10)];
            if (!preg_match('/^\d{5}(-\d{4})?$/', $address['zip'])) throw new Fail('invalid', 400, ['field' => 'zip']);
        }
        $coupon = strtoupper($this->field($in, 'coupon', 24, false));
        $hash = hash('sha256', json_encode([$in['items'] ?? null, $delivery, $address, $customer, $coupon]));
        if ($same = $this->sameOrder($key, $hash)) return $this->openPayment($same);
        if ($previous) $this->replace($previous);

        $lines = $this->readItems($in['items'] ?? null);
        $price = $this->price($lines, $coupon, $delivery, $address['state'] ?? '');
        if (($in['total'] ?? null) !== $price['total']) throw new Fail('price_changed', 409, ['price' => $price]);
        $token = bin2hex(random_bytes(32));
        try {
            $id = $this->atomic(function () use ($key, $hash, $token, $lang, $customer, $delivery, $address, $price, $coupon, $lines) {
                $this->run('INSERT INTO d3_orders (request_key,payload_hash,token_hash,token_enc,lang,name,email,phone,notes,delivery,address,subtotal,discount,shipping,tax,total,coupon,live,eta_from,eta_to,created_at)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [$key, $hash, hash('sha256', $token), $this->seal($token), $lang, ...array_values($customer), $delivery, $address ? json_encode($address) : null,
                    $price['subtotal'], $price['discount'], $price['shipping'], $price['tax'], $price['total'], $coupon ?: null, (int) $this->live(), $price['etaFrom'], $price['etaTo'], self::now()]);
                $id = (int) $this->db->lastInsertId();
                $this->run('UPDATE d3_orders SET number = ? WHERE id = ?', ['D3-' . (1000 + $id), $id]);
                foreach ($lines as $l) $this->run('INSERT INTO d3_order_items (order_id,slug,name,options,qty,unit_cents) VALUES (?,?,?,?,?,?)',
                    [$id, $l['product']['slug'], $l['data'][$lang]['name'], json_encode((object) $l['opts']), $l['count'], $l['unit']]);
                $this->hold($id);
                if ($coupon) { $this->coupon($coupon, $price['subtotal'], true); $this->run('UPDATE d3_coupons SET used = used + 1 WHERE code = ?', [$coupon]); }
                $this->log($id, 'customer', 'Order created');
                return $id;
            });
        } catch (PDOException $e) {
            // Two identical requests arrived at once: the second one uses the order of the first.
            if (($e->errorInfo[1] ?? 0) !== 1062 || !($same = $this->sameOrder($key, $hash))) throw $e;
            return $this->openPayment($same);
        }
        $this->count('order_created');
        return $this->openPayment($this->row('SELECT * FROM d3_orders WHERE id = ?', [$id]));
    }
    private function sameOrder(string $key, string $hash): ?array {
        $order = $this->row('SELECT * FROM d3_orders WHERE request_key = ?', [$key]);
        if ($order && !hash_equals($order['payload_hash'], $hash)) throw new Fail('duplicate', 409);
        return $order;
    }
    /** Units needed by the order, in a fixed sequence so two orders never block each other. */
    private function needs(int $order): array {
        return [
            $this->run('SELECT slug, SUM(qty) FROM d3_order_items WHERE order_id = ? GROUP BY slug ORDER BY slug', [$order])->fetchAll(PDO::FETCH_KEY_PAIR),
            $this->run('SELECT m.sku, SUM(m.qty * i.qty) FROM d3_order_items i JOIN d3_product_materials m ON m.slug = i.slug WHERE i.order_id = ? GROUP BY m.sku ORDER BY m.sku', [$order])->fetchAll(PDO::FETCH_KEY_PAIR),
        ];
    }
    private function hold(int $order): void {
        [$products, $materials] = $this->needs($order);
        foreach ($products as $slug => $qty) {
            $q = $this->run('UPDATE d3_products SET stock = stock - ? WHERE slug = ? AND stock >= ?', [$qty, $slug, $qty]);
            if (!$q->rowCount() && $this->row('SELECT 1 FROM d3_products WHERE slug = ? AND stock IS NOT NULL', [$slug])) throw new Fail('stock', 409, ['slug' => $slug]);
        }
        foreach ($materials as $sku => $qty) {
            if (!$this->run('UPDATE d3_materials SET stock = stock - ? WHERE sku = ? AND stock >= ?', [$qty, $sku, $qty])->rowCount()) throw new Fail('stock', 409);
        }
    }
    private function release(array $order): void {
        if (!$order['stock_held']) return;
        [$products, $materials] = $this->needs($order['id']);
        foreach ($products as $slug => $qty) $this->run('UPDATE d3_products SET stock = stock + ? WHERE slug = ? AND stock IS NOT NULL', [$qty, $slug]);
        foreach ($materials as $sku => $qty) $this->run('UPDATE d3_materials SET stock = stock + ? WHERE sku = ?', [$qty, $sku]);
        if ($order['coupon']) $this->run('UPDATE d3_coupons SET used = used - 1 WHERE code = ? AND used > 0', [$order['coupon']]);
        $this->run('UPDATE d3_orders SET stock_held = 0 WHERE id = ?', [$order['id']]);
    }
    public function log(int $order, string $who, string $what): void {
        $this->run('INSERT INTO d3_order_log (order_id,at,who,what) VALUES (?,?,?,?)', [$order, self::now(), $who, mb_substr($what, 0, 300)]);
    }

    // ---- Payment ----
    public function orderLink(array $order): string { return $this->config['site'] . '/pedido.html' . ($order['lang'] === 'es' ? '?lang=es' : '') . '#' . $this->unseal($order['token_enc']); }
    private function openPayment(array $order): array {
        $answer = ['order' => $order['id'], 'number' => $order['number'], 'token' => $this->unseal($order['token_enc'])];
        if ($order['payment'] !== 'pending') return $answer + ['url' => $this->orderLink($order)];
        if ($order['pay_url']) return $answer + ['url' => $order['pay_url']];
        // Stripe needs at least 30 minutes in the payment page. An older order is closed and the customer starts a new one.
        if (time() - strtotime($order['created_at'] . ' UTC') > 240) { $this->abandon($order, 'Payment page could not be opened in time; stock released'); throw new Fail('restart', 409); }
        $params = ['mode' => 'payment', 'payment_method_types' => ['card'], 'client_reference_id' => $order['number'], 'customer_email' => $order['email'],
            'locale' => $order['lang'], 'success_url' => $this->orderLink($order), 'cancel_url' => $this->orderLink($order) . '&cancelled',
            'expires_at' => strtotime($order['created_at'] . ' UTC') + 35 * 60,
            'metadata' => ['d3_order' => $order['number']], 'payment_intent_data' => ['metadata' => ['d3_order' => $order['number']], 'description' => 'Dreams 3D Makers ' . $order['number']], 'line_items' => []];
        $line = fn(string $name, int $cents, int $qty) => ['quantity' => $qty, 'price_data' => ['currency' => 'usd', 'unit_amount' => $cents, 'product_data' => ['name' => $name]]];
        foreach ($this->rows('SELECT * FROM d3_order_items WHERE order_id = ? ORDER BY id', [$order['id']]) as $item) $params['line_items'][] = $line($item['name'], $item['unit_cents'], $item['qty']);
        $es = $order['lang'] === 'es';
        if ($order['shipping']) $params['line_items'][] = $line($es ? 'Envío' : 'Shipping', $order['shipping'], 1);
        if ($order['tax']) $params['line_items'][] = $line($es ? 'Impuesto' : 'Sales tax', $order['tax'], 1);
        try {
            if ($order['discount']) {
                $coupon = $this->stripe->call('POST', '/v1/coupons', ['amount_off' => $order['discount'], 'currency' => 'usd', 'duration' => 'once', 'max_redemptions' => 1, 'name' => mb_substr($order['coupon'], 0, 40)], 'd3-coupon-' . $order['request_key']);
                $params['discounts'] = [['coupon' => $coupon['id']]];
            }
            $session = $this->stripe->call('POST', '/v1/checkout/sessions', $params, 'd3-order-' . $order['request_key']);
        } catch (StripeError $e) {
            $this->run('UPDATE d3_orders SET last_error = ? WHERE id = ?', [mb_substr($e->getMessage(), 0, 200), $order['id']]);
            throw new Fail('payment_unavailable', 502);
        }
        $this->run('UPDATE d3_orders SET stripe_session = ?, pay_url = ?, last_error = \'\' WHERE id = ?', [$session['id'], $session['url'], $order['id']]);
        return $answer + ['url' => $session['url']];
    }

    /** Stripe reports a payment. Each report is applied once. */
    public function webhook(string $body, string $signature): string {
        $event = $this->stripe->verify($body, $signature);
        $done = $this->atomic(function () use ($event) {
            try { $this->run('INSERT INTO d3_stripe_events (id,type,at) VALUES (?,?,?)', [$event['id'], $event['type'], self::now()]); }
            catch (PDOException $e) { if (($e->errorInfo[1] ?? 0) === 1062) return 'repeated'; throw $e; }
            $object = $event['data']['object'];
            if (in_array($event['type'], ['checkout.session.completed', 'checkout.session.async_payment_succeeded'], true)) return $this->applySession($object);
            if ($event['type'] === 'checkout.session.expired') return $this->applySession($object);
            if ($event['type'] === 'payment_intent.payment_failed') { $this->count('payment_failed', $object['last_payment_error']['decline_code'] ?? $object['last_payment_error']['code'] ?? ''); return 'counted'; }
            if ($event['type'] === 'charge.refunded') {
                $order = $this->row('SELECT * FROM d3_orders WHERE payment_intent = ? FOR UPDATE', [$object['payment_intent'] ?? '']);
                if (!$order) return 'ignored';
                $full = $object['amount_refunded'] >= $order['total'];
                if ($full) $this->run("UPDATE d3_orders SET payment = 'refunded', status = IF(status IN ('new','printing','ready'),'cancelled',status) WHERE id = ?", [$order['id']]);
                $this->log($order['id'], 'stripe', ($full ? 'Refunded ' : 'Partially refunded ') . number_format($object['amount_refunded'] / 100, 2));
                return 'refunded';
            }
            return 'ignored';
        });
        $this->sendEmails();
        return $done;
    }
    /** Applies the state of a Stripe payment page to its order. Runs inside a transaction. */
    private function applySession(array $s): string {
        $order = $this->row('SELECT * FROM d3_orders WHERE stripe_session = ? OR number = ? FOR UPDATE', [$s['id'], $s['metadata']['d3_order'] ?? '']);
        if (!$order) return 'ignored';                       // Payments of the quote flow use the same Stripe account.
        if (($s['status'] ?? '') === 'expired') {
            if ($order['payment'] !== 'pending' || $order['stripe_session'] !== $s['id']) return 'ignored';
            $this->release($order);
            $this->run("UPDATE d3_orders SET payment = 'expired', status = 'cancelled' WHERE id = ?", [$order['id']]);
            $this->log($order['id'], 'stripe', 'Payment page expired; stock released');
            return 'expired';
        }
        if (($s['payment_status'] ?? '') !== 'paid') return 'waiting';
        if (in_array($order['payment'], ['paid', 'refunded'], true)) return 'repeated';
        $review = [];
        if ($s['amount_total'] !== $order['total'] || $s['currency'] !== 'usd') $review[] = 'Amount does not match: ' . $s['amount_total'] . ' ' . $s['currency'];
        if ((bool) $s['livemode'] !== (bool) $order['live']) $review[] = 'Test and live modes do not match';
        if (!$order['stock_held']) {
            // Paid after the hold ended. The payment is kept and the owner decides.
            $review[] = 'Paid after the stock hold ended';
            $this->db->exec('SAVEPOINT again');
            try { $this->hold($order['id']); $this->run('UPDATE d3_orders SET stock_held = 1 WHERE id = ?', [$order['id']]); }
            catch (Fail) { $this->db->exec('ROLLBACK TO SAVEPOINT again'); $review[] = 'not enough stock now'; }
        }
        $this->run("UPDATE d3_orders SET payment = 'paid', status = 'new', paid_at = ?, payment_intent = ?, needs_review = ? WHERE id = ?",
            [self::now(), $s['payment_intent'] ?? null, mb_substr(implode('; ', $review), 0, 200), $order['id']]);
        $this->log($order['id'], 'stripe', 'Paid ' . number_format($s['amount_total'] / 100, 2) . ' USD' . ($review ? '. Review: ' . implode('; ', $review) : ''));
        $this->count('purchase');
        $this->queueEmail($order['id'], 'paid');
        $this->queueEmail($order['id'], 'admin');
        return 'paid';
    }
    /** Asks Stripe directly, for when its report is late or lost. */
    public function sync(array $order): void {
        if ($order['payment'] !== 'pending' || !$order['stripe_session']) return;
        try { $session = $this->stripe->call('GET', '/v1/checkout/sessions/' . $order['stripe_session']); } catch (StripeError) { return; }
        if ($session['status'] === 'open') return;
        $this->atomic(fn() => $this->applySession($session));
        $this->sendEmails();
    }
    /** Closes an unpaid order. Stripe goes first, so a customer cannot pay for a closed order. */
    public function abandon(array $order, string $why): string {
        if ($order['payment'] !== 'pending') return $order['payment'];
        if ($order['stripe_session']) {
            try { $this->stripe->call('POST', '/v1/checkout/sessions/' . $order['stripe_session'] . '/expire', []); }
            catch (StripeError $e) {
                if (!$e->answered) throw new Fail('payment_unavailable', 502);
                $this->sync($order);                         // Already paid or already expired.
                return $this->row('SELECT payment FROM d3_orders WHERE id = ?', [$order['id']])['payment'];
            }
        }
        return $this->atomic(function () use ($order, $why) {
            $now = $this->row('SELECT * FROM d3_orders WHERE id = ? FOR UPDATE', [$order['id']]);
            if ($now['payment'] !== 'pending') return $now['payment'];
            $this->release($now);
            $this->run("UPDATE d3_orders SET payment = 'expired', status = 'cancelled' WHERE id = ?", [$now['id']]);
            $this->log($now['id'], 'store', $why);
            return 'expired';
        });
    }
    private function replace(int $id): void {
        $order = $this->row('SELECT * FROM d3_orders WHERE id = ?', [$id]);
        if ($order && $order['payment'] === 'pending' && $this->abandon($order, 'Replaced by a new cart; stock released') === 'paid') throw new Fail('already_paid', 409, ['url' => $this->orderLink($order)]);
    }

    // ---- Customer view ----
    public function orderByToken(string $token): array {
        $order = preg_match('/^[0-9a-f]{64}$/', $token) ? $this->row('SELECT * FROM d3_orders WHERE token_hash = ?', [hash('sha256', $token)]) : null;
        return $order ?? throw new Fail('missing', 404);
    }
    public function view(array $o): array {
        $items = array_map(fn($i) => ['slug' => $i['slug'], 'name' => $i['name'], 'opts' => json_decode($i['options'], true), 'count' => $i['qty'], 'unit' => $i['unit_cents']],
            $this->rows('SELECT * FROM d3_order_items WHERE order_id = ? ORDER BY id', [$o['id']]));
        return ['number' => $o['number'], 'payment' => $o['payment'], 'status' => $o['status'], 'items' => $items, 'delivery' => $o['delivery'], 'address' => $o['address'] ? json_decode($o['address'], true) : null,
            'subtotal' => $o['subtotal'], 'discount' => $o['discount'], 'coupon' => $o['coupon'], 'shipping' => $o['shipping'], 'tax' => $o['tax'], 'total' => $o['total'],
            'etaFrom' => $o['eta_from'], 'etaTo' => $o['eta_to'], 'carrier' => $o['carrier'], 'tracking' => $o['tracking'], 'created' => $o['created_at'], 'test' => !$o['live'],
            'payUrl' => $o['payment'] === 'pending' ? $o['pay_url'] : null];
    }

    // ---- Emails ----
    public function queueEmail(int $id, string $kind): void {
        $o = $this->row('SELECT * FROM d3_orders WHERE id = ?', [$id]);
        [$to, $subject, $body] = Mail::compose($this, $o, $this->view($o), $kind);
        $this->run('INSERT IGNORE INTO d3_emails (order_id,kind,recipient,subject,body) VALUES (?,?,?,?,?)', [$id, $kind, $to, $subject, $body]);
    }
    /** Sends what is waiting. An email that fails stays in the list and is tried again. */
    public function sendEmails(): int {
        $sent = 0;
        foreach ($this->rows('SELECT * FROM d3_emails WHERE sent_at IS NULL AND attempts < 8 ORDER BY id LIMIT 20') as $mail) {
            // Only one process can take each attempt.
            if (!$this->run('UPDATE d3_emails SET attempts = attempts + 1, sent_at = ? WHERE id = ? AND sent_at IS NULL AND attempts = ?', [self::now(), $mail['id'], $mail['attempts']])->rowCount()) continue;
            if (Mail::send($this->config['mail'], $mail)) $sent++;
            else $this->run('UPDATE d3_emails SET sent_at = NULL WHERE id = ?', [$mail['id']]);
        }
        return $sent;
    }

    // ---- Daily counts, without personal data ----
    public function count(string $event, string $detail = ''): void {
        $this->run('INSERT INTO d3_events (day,event,detail) VALUES (?,?,?) ON DUPLICATE KEY UPDATE n = n + 1', [gmdate('Y-m-d'), $event, mb_substr($detail, 0, 80)]);
    }
    public function limit(string $what, string $who, int $max, int $seconds): void {
        $k = hash_hmac('sha256', $what . '|' . $who, $this->config['app_key']);
        $this->run('INSERT INTO d3_rate (k,n,until_at) VALUES (?,1,?) ON DUPLICATE KEY UPDATE n = IF(until_at < ?, 1, n + 1), until_at = IF(until_at < ?, VALUES(until_at), until_at)',
            [$k, gmdate('Y-m-d H:i:s', time() + $seconds), self::now(), self::now()]);
        if ($this->row('SELECT n FROM d3_rate WHERE k = ?', [$k])['n'] > $max) throw new Fail('rate', 429);
    }
    private function seal(string $text): string {
        $nonce = random_bytes(24);
        return base64_encode($nonce . sodium_crypto_secretbox($text, $nonce, hex2bin($this->config['app_key'])));
    }
    private function unseal(string $text): string {
        $raw = base64_decode($text);
        return sodium_crypto_secretbox_open(substr($raw, 24), substr($raw, 0, 24), hex2bin($this->config['app_key'])) ?: throw new LogicException('app_key changed');
    }
}
