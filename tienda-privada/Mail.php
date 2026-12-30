<?php
declare(strict_types=1);

final class Mail {
    private static function options(Shop $shop, array $item, string $lang): string {
        $spec = json_decode($shop->row('SELECT spec FROM d3_products WHERE slug = ?', [$item['slug']])['spec'] ?? '{}', true);
        $parts = [];
        foreach ($spec['fields'] ?? [] as $f) {
            $value = $item['opts'][$f['id']] ?? null;
            if ($value === null) continue;
            if ($f['type'] === 'color') $value = $shop->row('SELECT en, es FROM d3_colors WHERE id = ?', [$value])[$lang] ?? $value;
            if ($f['type'] === 'choice') foreach ($f['options'] as [$k, $es, $en]) if ($k === $value) $value = $lang === 'es' ? $es : $en;
            $parts[] = $f[$lang] . ': ' . $value;
        }
        return implode(', ', $parts);
    }
    public static function compose(Shop $shop, array $o, array $v, string $kind): array {
        $lang = $kind === 'admin' ? 'es' : $o['lang'];
        $t = fn(string $es, string $en) => $lang === 'es' ? $es : $en;
        $usd = fn(int $c) => '$' . number_format($c / 100, 2);
        $name = explode(' ', $o['name'])[0];
        $lines = [];
        foreach ($v['items'] as $i) { $x = self::options($shop, $i, $lang); $lines[] = '- ' . $i['count'] . ' × ' . $i['name'] . ($x ? ' (' . $x . ')' : '') . ': ' . $usd($i['count'] * $i['unit']); }
        $totals = ['Subtotal: ' . $usd($o['subtotal'])];
        if ($o['discount']) $totals[] = $t('Descuento ', 'Discount ') . $o['coupon'] . ': -' . $usd($o['discount']);
        $totals[] = $o['delivery'] === 'pickup' ? $t('Recogida en Stoughton: gratis', 'Pickup in Stoughton: free') : $t('Envío: ', 'Shipping: ') . $usd($o['shipping']);
        if ($o['tax']) $totals[] = $t('Impuesto: ', 'Sales tax: ') . $usd($o['tax']);
        $totals[] = 'Total: ' . $usd($o['total']) . ' USD';
        $a = $v['address'];
        $where = $a ? $o['name'] . "\n" . $a['line1'] . ($a['line2'] ? ', ' . $a['line2'] : '') . "\n" . $a['city'] . ', ' . $a['state'] . ' ' . $a['zip'] : $t('Recogida en Stoughton, WI. Te escribimos cuando esté listo.', 'Pickup in Stoughton, WI. We will email you when it is ready.');
        $when = $t('Fecha estimada: entre ', 'Estimated date: ') . $o['eta_from'] . $t(' y ', ' to ') . $o['eta_to'];
        $link = $shop->orderLink($o);
        $summary = implode("\n", $lines) . "\n\n" . implode("\n", $totals);
        $test = $o['live'] ? '' : $t('[PRUEBA] ', '[TEST] ');
        $track = $o['tracking'] ? $o['carrier'] . ' ' . $o['tracking'] . ($o['carrier'] === 'USPS' ? "\nhttps://tools.usps.com/go/TrackConfirmAction?tLabels=" . rawurlencode($o['tracking']) : '') : '';
        return match ($kind) {
            'paid' => [$o['email'], $test . $t('Pago recibido: pedido ', 'Payment received: order ') . $o['number'],
                $t("Hola $name:\n\nGracias por tu compra. Recibimos tu pago y tu pedido ", "Hi $name,\n\nThank you for your purchase. We received your payment and your order ") . $o['number'] . $t(" ya está en nuestra lista.\n\n", " is in our queue.\n\n")
                . $summary . "\n\n" . $where . "\n" . $when . "\n\n" . $t('Sigue tu pedido aquí: ', 'Follow your order here: ') . $link . "\n\n" . $t('Garantía de 30 días: ', '30-day warranty: ') . $shop->config['site'] . "/policies.html\n\nDreams 3D Makers\nStoughton, Wisconsin"],
            'admin' => [$shop->config['mail']['admin'], $test . 'Nuevo pedido pagado ' . $o['number'] . ' · ' . $usd($o['total']),
                "Pedido {$o['number']} pagado.\n\n{$o['name']}\n{$o['email']}\n{$o['phone']}\n\n$summary\n\n$where\n$when\n" . ($o['notes'] ? "\nNotas: {$o['notes']}\n" : '') . ($o['needs_review'] ? "\nREVISAR: {$o['needs_review']}\n" : '') . "\nPanel: " . $shop->config['site'] . '/gestion.html'],
            'ready' => [$o['email'], $test . $t('Tu pedido está listo: ', 'Your order is ready: ') . $o['number'], $t("Hola $name:\n\nTu pedido {$o['number']} está listo para recoger en Stoughton, WI. Responde a este correo para acordar la hora.\n\n", "Hi $name,\n\nYour order {$o['number']} is ready for pickup in Stoughton, WI. Reply to this email to set a time.\n\n") . $link . "\n\nDreams 3D Makers"],
            'shipped' => [$o['email'], $test . $t('Tu pedido va en camino: ', 'Your order is on its way: ') . $o['number'], $t("Hola $name:\n\nEnviamos tu pedido {$o['number']}.\n\n", "Hi $name,\n\nWe shipped your order {$o['number']}.\n\n") . $track . "\n\n" . $link . "\n\nDreams 3D Makers"],
        };
    }
    public static function send(array $config, array $mail): bool {
        $encode = fn(string $s) => mb_encode_mimeheader($s, 'UTF-8', 'B', "\r\n");
        $headers = ['From' => $encode($config['name']) . ' <' . $config['from'] . '>', 'Reply-To' => $config['admin'], 'MIME-Version' => '1.0', 'Content-Type' => 'text/plain; charset=UTF-8', 'Content-Transfer-Encoding' => 'base64'];
        return @mail($mail['recipient'], $encode($mail['subject']), chunk_split(base64_encode($mail['body'])), $headers);
    }
}
