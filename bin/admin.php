<?php
declare(strict_types=1);
// Creates or updates a panel user. Usage: D3_PASSWORD='...' php bin/admin.php you@example.com
if (PHP_SAPI !== 'cli') exit(1);
$shop = require dirname(__DIR__) . '/tienda-privada/boot.php';
$email = strtolower($argv[1] ?? ''); $password = getenv('D3_PASSWORD') ?: '';
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 12) exit("Give an email, and a password of 12 or more characters in D3_PASSWORD\n");
$shop->run('INSERT INTO d3_admins VALUES (?,?) ON DUPLICATE KEY UPDATE pass = VALUES(pass)', [$email, password_hash($password, PASSWORD_DEFAULT)]);
echo "Saved $email\n";
