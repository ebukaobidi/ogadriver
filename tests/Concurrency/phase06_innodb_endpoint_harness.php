<?php
/**
 * Phase 06 Isolated MariaDB/InnoDB Multi-Process Concurrency Harness.
 *
 * Tests 3 critical financial/dispatch concurrency invariants against a dedicated
 * temporary InnoDB database `ogadriver_innodb_p06` (never touches `ogadriver`):
 *   1. Concurrent payout requests (SELECT ... FOR UPDATE) -> zero double-spend
 *   2. Duplicate Paystack webhook credits (UNIQUE reference) -> zero double-credit
 *   3. Concurrent overlapping booking acceptance -> zero double-booking
 */
$dbName = 'ogadriver_innodb_p06';

if (($argv[1] ?? '') === '--worker') {
    $scenario = $argv[2] ?? '';
    $workerId = $argv[3] ?? '1';
    $pdo = new PDO("mysql:host=127.0.0.1;port=3306;dbname={$dbName}", 'root', '', [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    ]);

    if ($scenario === 'payout') {
        $pdo->beginTransaction();
        $stmt = $pdo->prepare('SELECT balance_kobo FROM wallets WHERE id = 1 FOR UPDATE');
        $stmt->execute();
        $bal = (int) $stmt->fetchColumn();
        usleep(120000);
        if ($bal >= 400000) {
            $pdo->prepare('UPDATE wallets SET balance_kobo = balance_kobo - 400000 WHERE id = 1')->execute();
            $pdo->prepare('INSERT INTO transactions (wallet_id, reference, amount_kobo, type) VALUES (1, ?, 400000, "payout")')
                ->execute(["PAYOUT_W{$workerId}"]);
            $pdo->commit();
            echo "PAYOUT_W{$workerId}:APPROVED\n";
        } else {
            $pdo->rollBack();
            echo "PAYOUT_W{$workerId}:REJECTED\n";
        }
        exit(0);
    }

    if ($scenario === 'webhook') {
        try {
            $pdo->beginTransaction();
            $pdo->prepare('SELECT id FROM wallets WHERE id = 1 FOR UPDATE')->execute();
            usleep(80000);
            $pdo->prepare('INSERT INTO transactions (wallet_id, reference, amount_kobo, type) VALUES (1, "PSK_REF_DUP_001", 500000, "credit")')->execute();
            $pdo->prepare('UPDATE wallets SET balance_kobo = balance_kobo + 500000 WHERE id = 1')->execute();
            $pdo->commit();
            echo "WEBHOOK_W{$workerId}:CREDITED\n";
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            // Phase 06.1: Only classify genuine duplicate-key (SQLSTATE 23000 / error 1062) as duplicate protection
            $sqlState = (string) ($e->errorInfo[0] ?? $e->getCode());
            $driverCode = (int) ($e->errorInfo[1] ?? 0);
            if ($sqlState === '23000' && $driverCode === 1062) {
                echo "WEBHOOK_W{$workerId}:DUPLICATE_IGNORED\n";
            } else {
                fwrite(STDERR, "UNEXPECTED_DB_ERROR: {$e->getMessage()}\n");
                exit(2);
            }
        }
        exit(0);
    }

    if ($scenario === 'booking') {
        $pdo->beginTransaction();
        $stmt = $pdo->prepare('SELECT status FROM bookings WHERE id = 1 FOR UPDATE');
        $stmt->execute();
        $status = (string) $stmt->fetchColumn();
        usleep(100000);
        if ($status === 'pending') {
            $pdo->prepare('UPDATE bookings SET status = "accepted", driver_id = ? WHERE id = 1')->execute([(int) $workerId]);
            $pdo->commit();
            echo "BOOKING_W{$workerId}:ACCEPTED\n";
        } else {
            $pdo->rollBack();
            echo "BOOKING_W{$workerId}:CONFLICT_409\n";
        }
        exit(0);
    }
    exit(1);
}

function runPair(string $script, string $scenario): array {
    $p1 = proc_open("php \"{$script}\" --worker {$scenario} 1", [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes1);
    $p2 = proc_open("php \"{$script}\" --worker {$scenario} 2", [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes2);
    $o1 = trim(stream_get_contents($pipes1[1]));
    $o2 = trim(stream_get_contents($pipes2[1]));
    proc_close($p1);
    proc_close($p2);
    return [$o1, $o2];
}

try {
    $pdo = new PDO('mysql:host=127.0.0.1;port=3306', 'root', '', [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    ]);
    $ver = $pdo->getAttribute(PDO::ATTR_SERVER_VERSION);
    $pdo->exec("DROP DATABASE IF EXISTS `{$dbName}`");
    $pdo->exec("CREATE DATABASE `{$dbName}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $pdo->exec("USE `{$dbName}`");
    $pdo->exec('CREATE TABLE wallets (id INT PRIMARY KEY, balance_kobo BIGINT NOT NULL) ENGINE=InnoDB');
    $pdo->exec('CREATE TABLE transactions (id INT AUTO_INCREMENT PRIMARY KEY, wallet_id INT NOT NULL, reference VARCHAR(64) NOT NULL UNIQUE, amount_kobo BIGINT NOT NULL, type VARCHAR(32) NOT NULL) ENGINE=InnoDB');
    $pdo->exec('CREATE TABLE bookings (id INT PRIMARY KEY, status VARCHAR(32) NOT NULL, driver_id INT NULL) ENGINE=InnoDB');
    $pdo->exec('INSERT INTO wallets (id, balance_kobo) VALUES (1, 500000)');
    $pdo->exec('INSERT INTO bookings (id, status, driver_id) VALUES (1, "pending", NULL)');

    [$p1, $p2] = runPair(__FILE__, 'payout');
    $balAfterPayout = (int) $pdo->query('SELECT balance_kobo FROM wallets WHERE id = 1')->fetchColumn();

    [$w1, $w2] = runPair(__FILE__, 'webhook');
    $balAfterWebhook = (int) $pdo->query('SELECT balance_kobo FROM wallets WHERE id = 1')->fetchColumn();
    $txCount = (int) $pdo->query('SELECT COUNT(*) FROM transactions')->fetchColumn();

    [$b1, $b2] = runPair(__FILE__, 'booking');
    $bookingStatus = (string) $pdo->query('SELECT status FROM bookings WHERE id = 1')->fetchColumn();

    $pdo->exec("DROP DATABASE IF EXISTS `{$dbName}`");

    echo "ENGINE={$ver}\n";
    echo "PAYOUT={$p1} | {$p2} | BAL_KOBO={$balAfterPayout}\n";
    echo "WEBHOOK={$w1} | {$w2} | BAL_KOBO={$balAfterWebhook} | TX_COUNT={$txCount}\n";
    echo "BOOKING={$b1} | {$b2} | STATUS={$bookingStatus}\n";

    $ok = ($balAfterPayout === 100000) && ($balAfterWebhook === 600000) && ($txCount === 2) && ($bookingStatus === 'accepted');
    echo 'HARNESS_STATUS=' . ($ok ? 'PASS' : 'FAIL') . "\n";
    exit($ok ? 0 : 1);
} catch (Throwable $e) {
    echo "HARNESS_STATUS=BLOCKED\nERROR=" . $e->getMessage() . "\n";
    exit(1);
}
