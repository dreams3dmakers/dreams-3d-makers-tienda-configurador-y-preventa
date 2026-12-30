<?php
declare(strict_types=1);
foreach (['Shop', 'Stripe', 'Mail', 'Admin'] as $file) require_once __DIR__ . "/$file.php";
return new Shop(require getenv('D3_CONFIG') ?: __DIR__ . '/config.php');
