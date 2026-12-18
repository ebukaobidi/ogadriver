<?php
/**
 * F01 Final Restricted-Account Laravel-Bootstrapped MariaDB/InnoDB Concurrency Harness.
 *
 * - ZERO hardcoded root credentials; reads TEST_DB_* exclusively from gitignored `.env.testing.local`
 * - Rejects non-local hosts and any DB name not matching `/^ogadriver_test_[a-f0-9]+$/`
 * - Credentials passed via child process environment, NEVER command-line arguments
 * - Executes FIN-03, FIN-04, FIN-05, FIN-06, and FIN-12 using actual Laravel migrations & CommercialTransactionService
 */
$root = realpath(__DIR__ . '/../..');

function loadRestrictedTestEnv(string $root): array {
    $file = $root . '/.env.testing.local';
    if (!is_file($file)) {
        throw new RuntimeException('Missing .env.testing.local; restricted test DB user must be provisioned first.');
    }
    $cfg = [];
    foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        if (str_starts_with(trim($line), '#') || !str_contains($line, '=')) continue;
        [$k, $v] = explode('=', $line, 2);
        $cfg[trim($k)] = trim($v);
    }
    $host = $cfg['TEST_DB_HOST'] ?? '';
    $user = $cfg['TEST_DB_USERNAME'] ?? '';
    if (!in_array($host, ['127.0.0.1', 'localhost'], true)) {
        throw new RuntimeException("Refusing non-local DB host: {$host}");
    }
    if ($user === '' || strtolower($user) === 'root') {
        throw new RuntimeException('Refusing root or empty DB user for routine concurrency testing.');
    }
    return [
        'host' => $host,
        'port' => $cfg['TEST_DB_PORT'] ?? '3306',
        'user' => $user,
        'pass' => $cfg['TEST_DB_PASSWORD'] ?? '',
    ];
}

if (($argv[1] ?? '') === '--worker') {
    $scenario = $argv[2] ?? '';
    $workerId = $argv[3] ?? '1';
    $userId = (int) ($argv[4] ?? 0);
    $targetId = (int) ($argv[5] ?? 0);
    $quoteId = (string) ($argv[6] ?? '');
    $idemKey = (string) ($argv[7] ?? '');
    $extra = (string) ($argv[8] ?? '');

    $dbName = (string) getenv('DB_DATABASE');
    if (!preg_match('/^ogadriver_test_[a-f0-9]+$/', $dbName)) {
        fwrite(STDERR, "Unauthorized DB name in worker: {$dbName}\n");
        exit(2);
    }

    require $root . '/vendor/autoload.php';
    $app = require $root . '/bootstrap/app.php';
    $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

    config([
        'commercial.gates.hire_application_fee_enabled' => true,
        'commercial.gates.direct_contract_fee_enabled' => true,
    ]);

    $svc = app(App\Services\CommercialTransactionService::class);
    $user = App\Models\User::findOrFail($userId);

    if ($scenario === 'job_apply') {
        $job = App\Models\TransportJob::findOrFail($targetId);
        $payload = $extra !== '' ? ['proposed_amount' => (int) $extra] : [];
        $res = $svc->executeJobApplication($user, $job, $idemKey, $quoteId, $payload);
        echo "W{$workerId}:" . ($res['success'] ? 'APPROVED' : ($res['error_code'] ?? 'REJECTED')) . "\n";
        exit(0);
    }

    if ($scenario === 'contract_accept') {
        $booking = App\Models\Booking::findOrFail($targetId);
        $res = $svc->executeDirectContractAcceptance($user, $booking, $idemKey, $quoteId);
        echo "W{$workerId}:" . ($res['success'] ? 'APPROVED' : ($res['error_code'] ?? 'REJECTED')) . "\n";
        exit(0);
    }

    if ($scenario === 'accept_booking') {
        auth()->login($user);
        $request = Illuminate\Http\Request::create('/api/bookings/' . $targetId . '/accept', 'POST', [
            'quote_id' => $quoteId,
            'idempotency_key' => $idemKey,
        ]);
        $request->headers->set('Idempotency-Key', $idemKey);
        app()->instance('request', $request);
        $response = app(App\Http\Controllers\Api\BookingController::class)->acceptBooking((string) $targetId);
        $payload = $response->getData(true);
        $code = $payload['error_code'] ?? ((($payload['success'] ?? false) === true) ? 'APPROVED' : 'REJECTED');
        echo "W{$workerId}:{$code}\n";
        exit(0);
    }

    if ($scenario === 'ride_subscription_purchase') {
        $res = $svc->executeRideSubscriptionPurchase($user, $targetId, $idemKey, $quoteId);
        $wallet = $user->fresh()->wallet;
        $avail = $wallet ? (string) $wallet->available_balance : 'NO_WALLET';
        echo "W{$workerId}:" . ($res['success'] ? 'APPROVED' : ($res['error_code'] ?? 'REJECTED')) . ":AVAIL={$avail}\n";
        exit(0);
    }

    if ($scenario === 'payout_reserve') {
        $parts = $extra !== '' ? explode(',', $extra) : [];
        $amountKobo = (int) ($parts[0] ?? 400000);
        $destinationId = isset($parts[1]) ? (int) $parts[1] : null;
        if (!$destinationId) {
            $destinationId = App\Models\PayoutDestination::where('user_id', $user->id)->where('is_authorized', true)->value('id');
        }
        $res = $svc->executePayoutReservation($user, $amountKobo, $idemKey, $destinationId);
        echo "W{$workerId}:" . ($res['success'] ? 'APPROVED' : ($res['error_code'] ?? 'REJECTED')) . "\n";
        exit(0);
    }

    if ($scenario === 'wallet_credit') {
        $payment = App\Models\Payment::findOrFail($targetId);
        app(App\Services\PaymentService::class)->creditWallet($user, $payment);
        echo "W{$workerId}:APPROVED\n";
        exit(0);
    }

    if ($scenario === 'refund') {
        $amountKobo = (int) ($extra !== '' ? $extra : 70000);
        $refundEvent = [
            'event_type' => 'approved_administrative_refund',
            'event_reference' => 'FIN09_EVENT_' . $idemKey,
            'policy' => 'approved',
        ];
        try {
            $res = $svc->executeAuthorizedRefund($user, $quoteId, $amountKobo, $idemKey, $refundEvent);
        } catch (Illuminate\Database\QueryException $e) {
            if (!str_contains($e->getMessage(), '1213')) {
                throw $e;
            }
            $res = $svc->executeAuthorizedRefund($user, $quoteId, $amountKobo, $idemKey, $refundEvent);
        }
        echo "W{$workerId}:" . ($res['success'] ? 'APPROVED' : ($res['error_code'] ?? 'REJECTED')) . "\n";
        exit(0);
    }

    if ($scenario === 'reconcile_payout') {
        $res = $svc->reconcilePayout($quoteId, $extra !== '' ? $extra : 'failed', $quoteId);
        echo "W{$workerId}:" . ($res['success'] ? 'APPROVED' : ($res['error_code'] ?? 'REJECTED')) . "\n";
        exit(0);
    }

    if ($scenario === 'provider_submit') {
        $mock = Mockery::mock(App\Services\PaystackTransferService::class);
        $mock->shouldReceive('initiateTransfer')->once()->andReturn([
            'success' => true,
            'status' => 'pending',
            'transfer_code' => 'TRF_FIN_PROVIDER_' . $workerId,
            'message' => 'Mock provider accepted',
        ]);
        app()->instance(App\Services\PaystackTransferService::class, $mock);
        $res = app(App\Services\CommercialTransactionService::class)->submitReservedPayout($quoteId);
        $label = ($res['idempotent_replay'] ?? false)
            ? 'REPLAY'
            : (($res['success'] ?? false) ? 'APPROVED' : ($res['error_code'] ?? 'REJECTED'));
        echo "W{$workerId}:{$label}:REF=" . ($res['provider_transfer_id'] ?? '') . "\n";
        exit(0);
    }

    exit(1);
}

$cfg = loadRestrictedTestEnv($root);
$dbName = 'ogadriver_test_' . bin2hex(random_bytes(4));
$created = false;

$baseEnv = [];
foreach (array_merge($_ENV, $_SERVER) as $k => $v) {
    if (is_scalar($v)) $baseEnv[$k] = (string) $v;
}
$childEnv = array_merge($baseEnv, [
    'APP_ENV' => 'testing',
    'DB_CONNECTION' => 'mysql',
    'DB_HOST' => $cfg['host'],
    'DB_PORT' => $cfg['port'],
    'DB_DATABASE' => $dbName,
    'DB_USERNAME' => $cfg['user'],
    'DB_PASSWORD' => $cfg['pass'],
]);

function runConcurrentPair(string $cmd1, string $cmd2, string $root, array $env): array {
    $p1 = proc_open($cmd1, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes1, $root, $env);
    $p2 = proc_open($cmd2, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes2, $root, $env);
    $o1 = trim(stream_get_contents($pipes1[1]));
    $err1 = trim(stream_get_contents($pipes1[2]));
    $o2 = trim(stream_get_contents($pipes2[1]));
    $err2 = trim(stream_get_contents($pipes2[2]));
    $e1 = proc_close($p1);
    $e2 = proc_close($p2);
    if ($e1 !== 0 || $e2 !== 0) {
        throw new RuntimeException("Worker error (exit {$e1},{$e2}): {$err1} | {$err2}");
    }
    return [$o1, $o2];
}

try {
    $pdo = new PDO("mysql:host={$cfg['host']};port={$cfg['port']}", $cfg['user'], $cfg['pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $ver = $pdo->getAttribute(PDO::ATTR_SERVER_VERSION);
    $pdo->exec("CREATE DATABASE `{$dbName}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $created = true;

    $migProc = proc_open('php artisan migrate --force', [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $migPipes, $root, $childEnv);
    $migOut = stream_get_contents($migPipes[1]);
    $migErr = stream_get_contents($migPipes[2]);
    $migExit = proc_close($migProc);
    if ($migExit !== 0) {
        throw new RuntimeException("MIGRATION_FAILED (exit {$migExit}): {$migOut}\n{$migErr}");
    }

    foreach (['APP_ENV', 'DB_CONNECTION', 'DB_HOST', 'DB_PORT', 'DB_DATABASE', 'DB_USERNAME', 'DB_PASSWORD'] as $ek) {
        putenv("{$ek}={$childEnv[$ek]}");
    }

    require $root . '/vendor/autoload.php';
    $app = require $root . '/bootstrap/app.php';
    $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
    config([
        'commercial.gates.hire_application_fee_enabled' => true,
        'commercial.gates.direct_contract_fee_enabled' => true,
    ]);

    $drvRole = App\Models\Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
    $hirerRole = App\Models\Role::firstOrCreate(['slug' => 'hirer'], ['name' => 'Hirer', 'description' => 'Hirer']);
    $driverUser = App\Models\User::create([
        'name' => 'F01 Final Driver', 'email' => 'f01_final_drv@example.test', 'phone' => '+2348011112222',
        'password' => bcrypt('password'), 'role_id' => $drvRole->id, 'is_active' => true,
    ]);
    $driver = App\Models\Driver::create(['user_id' => $driverUser->id, 'status' => 'active', 'has_vehicle' => false]);
    $driver->forceFill(['biometric_verified' => true, 'operative_preferences' => json_encode(['service_category' => 'professional_hire'])])->save();
    App\Models\DriverDocument::create([
        'driver_id' => $driver->id, 'document_type' => 'drivers_license', 'file_path' => 'driver-documents/lic.pdf',
        'status' => 'approved', 'is_verified' => true, 'expiry_date' => now()->addYear(),
    ]);
    App\Models\Guarantor::create([
        'driver_id' => $driver->id, 'full_name' => 'G', 'phone_number' => '+2348099999999', 'email' => 'g@example.test',
        'employment_type' => 'corporate_employee', 'id_type' => 'nin', 'id_number' => '12345678901', 'is_verified' => true,
    ]);
    $wallet = App\Models\Wallet::create([
        'user_id' => $driverUser->id, 'balance' => 200, 'available_balance' => 200, 'currency' => 'NGN',
    ]);
    $hirerUser = App\Models\User::create([
        'name' => 'H', 'email' => 'f01_final_h@example.test', 'phone' => '+2348033334444',
        'password' => bcrypt('password'), 'role_id' => $hirerRole->id, 'is_active' => true,
    ]);
    $hirer = App\Models\Hirer::create(['user_id' => $hirerUser->id]);
    $txSvc = app(App\Services\CommercialTransactionService::class);
    $script = __FILE__;

    // FIN-04: Two competing NGN 150 job apps vs NGN 200 balance (valid quotes)
    $j1 = App\Models\TransportJob::create([
        'hirer_id' => $hirer->id, 'title' => 'J1', 'description' => 'D', 'vehicle_type' => 'sedan',
        'pickup_location' => 'VI', 'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'pickup_time' => now()->addDay(),
        'dropoff_location' => 'Ikoyi', 'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43, 'amount' => 150000, 'status' => 'published',
    ]);
    $j2 = App\Models\TransportJob::create([
        'hirer_id' => $hirer->id, 'title' => 'J2', 'description' => 'D', 'vehicle_type' => 'sedan',
        'pickup_location' => 'VI', 'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'pickup_time' => now()->addDay(),
        'dropoff_location' => 'Ikoyi', 'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43, 'amount' => 150000, 'status' => 'published',
    ]);
    $q1 = $txSvc->issueQuote($driverUser->fresh(), 'open_job_application', (string) $j1->id);
    $q2 = $txSvc->issueQuote($driverUser->fresh(), 'open_job_application', (string) $j2->id);
    [$f4a, $f4b] = runConcurrentPair(
        "php \"{$script}\" --worker job_apply 1 {$driverUser->id} {$j1->id} {$q1['quote_id']} FIN04_K1",
        "php \"{$script}\" --worker job_apply 2 {$driverUser->id} {$j2->id} {$q2['quote_id']} FIN04_K2",
        $root, $childEnv
    );
    $balFin04 = (string) $wallet->fresh()->available_balance;
    $appsFin04 = App\Models\JobApplication::count();

    // FIN-05: Concurrent duplicate direct contract acceptance (Total 3,000 / Avail 1,500 -> Total 2,000 / Avail 500)
    $wallet->forceFill(['balance' => '3000.00', 'available_balance' => '1500.00'])->save();
    $c1 = App\Models\Booking::create([
        'hirer_id' => $hirer->id, 'driver_id' => $driver->id, 'title' => 'Direct C1', 'vehicle_type' => 'sedan',
        'booking_mode' => 'direct', 'status' => 'pending', 'pickup_location' => 'VI',
        'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'dropoff_location' => 'Ikoyi',
        'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43,
        'pickup_time' => now()->addDays(5), 'start_date' => now()->addDays(5), 'end_date' => now()->addDays(6), 'agreed_rate' => 150000,
    ]);
    $qc1a = $txSvc->issueQuote($driverUser->fresh(), 'direct_contract_acceptance', (string) $c1->id);
    $qc1b = $txSvc->issueQuote($driverUser->fresh(), 'direct_contract_acceptance', (string) $c1->id);
    [$f5a, $f5b] = runConcurrentPair(
        "php \"{$script}\" --worker contract_accept 1 {$driverUser->id} {$c1->id} {$qc1a['quote_id']} FIN05_K1",
        "php \"{$script}\" --worker contract_accept 2 {$driverUser->id} {$c1->id} {$qc1b['quote_id']} FIN05_K2",
        $root, $childEnv
    );
    $totFin05 = (string) $wallet->fresh()->balance;
    $availFin05 = (string) $wallet->fresh()->available_balance;

    // FIN-06: Concurrent overlapping direct contracts for the same driver (Total 5,000 / Avail 5,000)
    $wallet->forceFill(['balance' => '5000.00', 'available_balance' => '5000.00'])->save();
    $c2 = App\Models\Booking::create([
        'hirer_id' => $hirer->id, 'driver_id' => $driver->id, 'title' => 'Overlap C2', 'vehicle_type' => 'sedan',
        'booking_mode' => 'direct', 'status' => 'pending', 'pickup_location' => 'VI',
        'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'dropoff_location' => 'Ikoyi',
        'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43,
        'pickup_time' => now()->addDays(10), 'start_date' => now()->addDays(10), 'end_date' => now()->addDays(11), 'agreed_rate' => 150000,
    ]);
    $c3 = App\Models\Booking::create([
        'hirer_id' => $hirer->id, 'driver_id' => $driver->id, 'title' => 'Overlap C3', 'vehicle_type' => 'sedan',
        'booking_mode' => 'direct', 'status' => 'pending', 'pickup_location' => 'VI',
        'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'dropoff_location' => 'Ikoyi',
        'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43,
        'pickup_time' => now()->addDays(10)->addHour(), 'start_date' => now()->addDays(10), 'end_date' => now()->addDays(11), 'agreed_rate' => 150000,
    ]);
    $qc2 = $txSvc->issueQuote($driverUser->fresh(), 'direct_contract_acceptance', (string) $c2->id);
    $qc3 = $txSvc->issueQuote($driverUser->fresh(), 'direct_contract_acceptance', (string) $c3->id);
    [$f6a, $f6b] = runConcurrentPair(
        "php \"{$script}\" --worker contract_accept 1 {$driverUser->id} {$c2->id} {$qc2['quote_id']} FIN06_K1",
        "php \"{$script}\" --worker contract_accept 2 {$driverUser->id} {$c3->id} {$qc3['quote_id']} FIN06_K2",
        $root, $childEnv
    );
    $acceptedOverlap = App\Models\Booking::whereIn('id', [$c2->id, $c3->id])->where('status', 'accepted')->count();

    // FIN-06 cross-service: concurrent overlapping Ride acceptance and Hire acceptance.
    $xRole = App\Models\Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
    $xHirerRole = App\Models\Role::firstOrCreate(['slug' => 'hirer'], ['name' => 'Hirer', 'description' => 'Hirer']);
    $xHirerUser = App\Models\User::create([
        'name' => 'FIN06X Hirer', 'email' => 'fin06x_hirer@example.test', 'phone' => '+2348066660001',
        'password' => bcrypt('password'), 'role_id' => $xHirerRole->id, 'is_active' => true,
    ]);
    $xHirer = App\Models\Hirer::create(['user_id' => $xHirerUser->id]);
    $xUser = App\Models\User::create([
        'name' => 'FIN06X Dual Partner', 'email' => 'fin06x_partner@example.test', 'phone' => '+2348066660002',
        'password' => bcrypt('password'), 'role_id' => $xRole->id, 'is_active' => true,
    ]);
    $xDriver = App\Models\Driver::create([
        'user_id' => $xUser->id, 'status' => 'active', 'has_vehicle' => true, 'is_available' => true,
    ]);
    $xDriver->forceFill([
        'biometric_verified' => true,
        'operative_preferences' => json_encode(['service_category' => 'dual_service']),
    ])->save();
    App\Models\Guarantor::create([
        'driver_id' => $xDriver->id,
        'full_name' => 'FIN06X Guarantor',
        'phone_number' => '+2348066660099',
        'email' => 'fin06x_guarantor@example.test',
        'employment_type' => 'business_owner',
        'id_number' => 'FIN06X-ID',
        'is_verified' => true,
        'verified_at' => now(),
    ]);
    App\Models\DriverDocument::create([
        'driver_id' => $xDriver->id, 'document_type' => 'drivers_license', 'file_path' => 'driver-documents/fin06x-license.pdf',
        'status' => 'approved', 'is_verified' => true, 'expiry_date' => now()->addYear(),
    ]);
    App\Models\DriverDocument::create([
        'driver_id' => $xDriver->id, 'document_type' => 'vehicle_registration', 'file_path' => 'driver-documents/fin06x-vehicle.pdf',
        'status' => 'approved', 'is_verified' => true, 'expiry_date' => now()->addYear(),
    ]);
    App\Models\DriverVehicle::create([
        'driver_id' => $xDriver->id, 'make' => 'Toyota', 'model' => 'Corolla', 'year' => 2022,
        'color' => 'Black', 'plate_number' => 'FIN-06X', 'vehicle_type' => 'sedan', 'ownership_type' => 'personal',
    ]);
    $xWallet = App\Models\Wallet::create([
        'user_id' => $xUser->id, 'balance' => '5000.00', 'available_balance' => '5000.00',
        'currency' => 'NGN', 'status' => 'active',
    ]);
    App\Models\Subscription::create([
        'user_id' => $xUser->id, 'type' => 'driver_monthly', 'status' => 'active', 'amount' => 6000,
        'starts_at' => now()->subDay(), 'ends_at' => now()->addMonth(),
    ]);
    $xStart = now()->addDays(20);
    $xRide = App\Models\Booking::create([
        'hirer_id' => $xHirer->id, 'driver_id' => $xDriver->id, 'title' => 'FIN06X Ride', 'vehicle_type' => 'sedan',
        'booking_mode' => 'ride', 'status' => 'pending', 'pickup_location' => 'VI',
        'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'dropoff_location' => 'Ikoyi',
        'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43,
        'pickup_time' => $xStart, 'start_date' => $xStart, 'end_date' => $xStart->copy()->addHours(3), 'agreed_rate' => 4500,
    ]);
    $xHire = App\Models\Booking::create([
        'hirer_id' => $xHirer->id, 'driver_id' => $xDriver->id, 'title' => 'FIN06X Hire', 'vehicle_type' => 'sedan',
        'booking_mode' => 'direct', 'status' => 'pending', 'pickup_location' => 'VI',
        'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'dropoff_location' => 'Lekki',
        'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.47,
        'pickup_time' => $xStart->copy()->addHour(), 'start_date' => $xStart, 'end_date' => $xStart->copy()->addHours(4), 'agreed_rate' => 20000,
    ]);
    $xHireQuote = $txSvc->issueQuote($xUser->fresh(), 'direct_contract_acceptance', (string) $xHire->id);
    [$fin06xA, $fin06xB] = runConcurrentPair(
        "php \"{$script}\" --worker accept_booking 1 {$xUser->id} {$xRide->id} \"\" FIN06X_RIDE",
        "php \"{$script}\" --worker accept_booking 2 {$xUser->id} {$xHire->id} {$xHireQuote['quote_id']} FIN06X_HIRE",
        $root, $childEnv
    );
    $fin06xAccepted = App\Models\Booking::whereIn('id', [$xRide->id, $xHire->id])->where('status', 'accepted')->count();
    $fin06xDebits = App\Models\Transaction::where('wallet_id', $xWallet->id)->count();
    $xClear = App\Models\Booking::create([
        'hirer_id' => $xHirer->id, 'driver_id' => $xDriver->id, 'title' => 'FIN06X Clear', 'vehicle_type' => 'sedan',
        'booking_mode' => 'direct', 'status' => 'pending', 'pickup_location' => 'VI',
        'pickup_latitude' => 6.42, 'pickup_longitude' => 3.42, 'dropoff_location' => 'Lekki',
        'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.47,
        'pickup_time' => now()->addDays(40), 'start_date' => now()->addDays(40), 'end_date' => now()->addDays(41), 'agreed_rate' => 20000,
    ]);
    $clearQuote = $txSvc->issueQuote($xUser->fresh(), 'direct_contract_acceptance', (string) $xClear->id);
    auth()->login($xUser->fresh());
    $clearRequest = Illuminate\Http\Request::create('/api/bookings/' . $xClear->id . '/accept', 'POST', [
        'quote_id' => $clearQuote['quote_id'] ?? '',
        'idempotency_key' => 'FIN06X_CLEAR',
    ]);
    $clearRequest->headers->set('Idempotency-Key', 'FIN06X_CLEAR');
    app()->instance('request', $clearRequest);
    $clearResponse = app(App\Http\Controllers\Api\BookingController::class)->acceptBooking((string) $xClear->id);
    $fin06xClear = ($clearResponse->getData(true)['success'] ?? false) ? 'APPROVED' : ($clearResponse->getData(true)['error_code'] ?? 'REJECTED');

    // FIN-07: Concurrent duplicate Ride subscription purchase
    (new \Database\Seeders\SubscriptionPlanSeeder())->run();
    $rideRole = App\Models\Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
    $rideUser = App\Models\User::create([
        'name' => 'F02 Concurrent Ride Driver', 'email' => 'f02_fin07@example.test', 'phone' => '+2348044445555',
        'password' => bcrypt('password'), 'role_id' => $rideRole->id, 'is_active' => true,
    ]);
    $rideDriver = App\Models\Driver::create([
        'user_id' => $rideUser->id, 'status' => 'active', 'has_vehicle' => true, 'is_available' => true,
    ]);
    $rideDriver->forceFill([
        'biometric_verified' => true,
        'operative_preferences' => json_encode(['service_category' => 'ride']),
    ])->save();
    App\Models\DriverDocument::create([
        'driver_id' => $rideDriver->id, 'document_type' => 'drivers_license', 'file_path' => 'driver-documents/fin07-license.pdf',
        'status' => 'approved', 'is_verified' => true, 'expiry_date' => now()->addYear(),
    ]);
    App\Models\DriverDocument::create([
        'driver_id' => $rideDriver->id, 'document_type' => 'vehicle_registration', 'file_path' => 'driver-documents/fin07-vehicle.pdf',
        'status' => 'approved', 'is_verified' => true, 'expiry_date' => now()->addYear(),
    ]);
    App\Models\DriverVehicle::create([
        'driver_id' => $rideDriver->id, 'make' => 'Toyota', 'model' => 'Corolla', 'year' => 2021,
        'color' => 'Silver', 'plate_number' => 'FIN-07-XY', 'vehicle_type' => 'sedan', 'ownership_type' => 'personal',
    ]);
    $rideWallet = App\Models\Wallet::create([
        'user_id' => $rideUser->id, 'balance' => '10000.00', 'available_balance' => '8000.00',
        'currency' => 'NGN', 'status' => 'active',
    ]);
    $monthly = App\Models\SubscriptionPlan::where('target_role', 'operative')
        ->where('driver_category', 'with_car')->where('period', 'Monthly')->firstOrFail();
    $fin07QuoteA = $txSvc->issueQuote($rideUser->fresh(), 'ride_subscription_purchase', (string) $monthly->id);
    [$fin07A, $fin07B] = runConcurrentPair(
        "php \"{$script}\" --worker ride_subscription_purchase 1 {$rideUser->id} {$monthly->id} {$fin07QuoteA['quote_id']} FIN07_SAME",
        "php \"{$script}\" --worker ride_subscription_purchase 2 {$rideUser->id} {$monthly->id} {$fin07QuoteA['quote_id']} FIN07_SAME",
        $root, $childEnv
    );
    $fin07Debits = App\Models\Transaction::where('category', 'subscription')->count();
    $fin07Entitlements = App\Models\Subscription::where('user_id', $rideUser->id)->where('service_category', 'ride')->count();
    $fin07Total = (string) $rideWallet->fresh()->balance;
    $fin07Avail = (string) $rideWallet->fresh()->available_balance;

    // FIN-07 replay: isolated synthetic account for different idempotency keys
    $rideDiffUser = App\Models\User::create([
        'name' => 'F02 Concurrent Ride Driver Diff', 'email' => 'f02_fin07_diff@example.test', 'phone' => '+2348044446666',
        'password' => bcrypt('password'), 'role_id' => $rideRole->id, 'is_active' => true,
    ]);
    $rideDiffDriver = App\Models\Driver::create([
        'user_id' => $rideDiffUser->id, 'status' => 'active', 'has_vehicle' => true, 'is_available' => true,
    ]);
    $rideDiffDriver->forceFill([
        'biometric_verified' => true,
        'operative_preferences' => json_encode(['service_category' => 'ride']),
    ])->save();
    App\Models\DriverDocument::create([
        'driver_id' => $rideDiffDriver->id, 'document_type' => 'drivers_license', 'file_path' => 'driver-documents/fin07-diff-license.pdf',
        'status' => 'approved', 'is_verified' => true, 'expiry_date' => now()->addYear(),
    ]);
    App\Models\DriverDocument::create([
        'driver_id' => $rideDiffDriver->id, 'document_type' => 'vehicle_registration', 'file_path' => 'driver-documents/fin07-diff-vehicle.pdf',
        'status' => 'approved', 'is_verified' => true, 'expiry_date' => now()->addYear(),
    ]);
    App\Models\DriverVehicle::create([
        'driver_id' => $rideDiffDriver->id, 'make' => 'Toyota', 'model' => 'Corolla', 'year' => 2021,
        'color' => 'Silver', 'plate_number' => 'FIN-07-DIFF', 'vehicle_type' => 'sedan', 'ownership_type' => 'personal',
    ]);
    $rideDiffWallet = App\Models\Wallet::create([
        'user_id' => $rideDiffUser->id, 'balance' => '20000.00', 'available_balance' => '20000.00',
        'currency' => 'NGN', 'status' => 'active',
    ]);
    $fin07DiffQuoteA = $txSvc->issueQuote($rideDiffUser->fresh(), 'ride_subscription_purchase', (string) $monthly->id);
    $fin07DiffQuoteB = $txSvc->issueQuote($rideDiffUser->fresh(), 'ride_subscription_purchase', (string) $monthly->id);
    [$fin07DiffA, $fin07DiffB] = runConcurrentPair(
        "php \"{$script}\" --worker ride_subscription_purchase 1 {$rideDiffUser->id} {$monthly->id} {$fin07DiffQuoteA['quote_id']} FIN07_DIFF_A",
        "php \"{$script}\" --worker ride_subscription_purchase 2 {$rideDiffUser->id} {$monthly->id} {$fin07DiffQuoteB['quote_id']} FIN07_DIFF_B",
        $root, $childEnv
    );
    $fin07DiffDebits = App\Models\Transaction::where('wallet_id', $rideDiffWallet->id)->where('category', 'subscription')->count();
    $fin07DiffEntitlements = App\Models\Subscription::where('user_id', $rideDiffUser->id)->where('service_category', 'ride')->count();

    // FIN-08: Two competing subscription purchases with insufficient combined eligible funds
    $rideWallet->forceFill(['balance' => '6000.00', 'available_balance' => '6000.00'])->save();
    App\Models\Subscription::where('user_id', $rideUser->id)->delete();
    App\Models\Transaction::where('wallet_id', $rideWallet->id)->delete();
    $weekly = App\Models\SubscriptionPlan::where('target_role', 'operative')
        ->where('driver_category', 'with_car')->where('period', 'Weekly')->firstOrFail();
    $fin08QuoteA = $txSvc->issueQuote($rideUser->fresh(), 'ride_subscription_purchase', (string) $monthly->id);
    $fin08QuoteB = $txSvc->issueQuote($rideUser->fresh(), 'ride_subscription_purchase', (string) $weekly->id);
    [$fin08A, $fin08B] = runConcurrentPair(
        "php \"{$script}\" --worker ride_subscription_purchase 1 {$rideUser->id} {$monthly->id} {$fin08QuoteA['quote_id']} FIN08_K1",
        "php \"{$script}\" --worker ride_subscription_purchase 2 {$rideUser->id} {$weekly->id} {$fin08QuoteB['quote_id']} FIN08_K2",
        $root, $childEnv
    );
    $fin08Debits = App\Models\Transaction::where('wallet_id', $rideWallet->id)->where('category', 'subscription')->count();
    $fin08Entitlements = App\Models\Subscription::where('user_id', $rideUser->id)->where('service_category', 'ride')->count();
    $fin08Avail = (string) $rideWallet->fresh()->available_balance;

    // FIN-01: competing NGN 4,000 payout reservations
    $fin1Role = App\Models\Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
    $fin1User = App\Models\User::create([
        'name' => 'FIN1 Payout Driver', 'email' => 'fin1@example.test', 'phone' => '+2348055556666',
        'password' => bcrypt('password'), 'role_id' => $fin1Role->id, 'is_active' => true,
    ]);
    $fin1Driver = App\Models\Driver::create(['user_id' => $fin1User->id, 'status' => 'active', 'has_vehicle' => true]);
    $fin1User->forceFill([
        'bank_code' => '058', 'bank_name' => 'GTBank',
        'account_number' => '1234567890', 'account_name' => 'FIN1 Payout Driver',
    ])->save();
    $fin1Wallet = App\Models\Wallet::create([
        'user_id' => $fin1User->id, 'balance' => '5000.00', 'available_balance' => '5000.00',
        'currency' => 'NGN', 'status' => 'active',
    ]);
    App\Models\PayoutDestination::create([
        'user_id' => $fin1User->id, 'bank_code' => '058', 'bank_name' => 'GTBank',
        'account_number_last4' => '7890', 'account_number_hash' => hash('sha256', '1234567890|' . $fin1User->id),
        'account_name_verified' => 'FIN1 Payout Driver', 'verification_status' => 'verified',
        'provider' => 'paystack', 'provider_verification_reference' => 'NUBAN_FIN1',
        'recipient_code' => 'RCP_FIN1', 'verified_at' => now(), 'is_authorized' => true,
    ]);
    [$fin1A, $fin1B] = runConcurrentPair(
        "php \"{$script}\" --worker payout_reserve 1 {$fin1User->id} 0 \"\" FIN1_A 400000",
        "php \"{$script}\" --worker payout_reserve 2 {$fin1User->id} 0 \"\" FIN1_B 400000",
        $root, $childEnv
    );
    $fin1Reserved = App\Models\Transaction::where('wallet_id', $fin1Wallet->id)->where('category', 'withdrawal')->count();
    $fin1Avail = (string) $fin1Wallet->fresh()->available_balance;
    $fin1Payout = App\Models\Transaction::where('wallet_id', $fin1Wallet->id)->where('category', 'withdrawal')->first();
    [$providerA, $providerB] = $fin1Payout
        ? runConcurrentPair(
            "php \"{$script}\" --worker provider_submit 1 {$fin1User->id} 0 {$fin1Payout->reference} PROVIDER_A",
            "php \"{$script}\" --worker provider_submit 2 {$fin1User->id} 0 {$fin1Payout->reference} PROVIDER_B",
            $root, $childEnv
        )
        : ['NOT_APPLICABLE', 'NOT_APPLICABLE'];

    // FIN-02: concurrent duplicate valid wallet funding callback
    $fin2User = App\Models\User::create([
        'name' => 'FIN2 Funding User', 'email' => 'fin2@example.test', 'phone' => '+2348055557777',
        'password' => bcrypt('password'), 'role_id' => $fin1Role->id, 'is_active' => true,
    ]);
    $fin2Wallet = App\Models\Wallet::create([
        'user_id' => $fin2User->id, 'balance' => '1000.00', 'available_balance' => '1000.00',
        'currency' => 'NGN', 'status' => 'active',
    ]);
    $fin2Payment = App\Models\Payment::create([
        'user_id' => $fin2User->id, 'reference' => 'FIN2_CALLBACK', 'provider_reference' => 'FIN2_CALLBACK',
        'provider' => 'paystack', 'purpose' => 'wallet_topup', 'amount' => '500.00',
        'currency' => 'NGN', 'status' => 'success', 'paid_at' => now(),
    ]);
    [$fin2A, $fin2B] = runConcurrentPair(
        "php \"{$script}\" --worker wallet_credit 1 {$fin2User->id} {$fin2Payment->id} \"\" FIN2_A",
        "php \"{$script}\" --worker wallet_credit 2 {$fin2User->id} {$fin2Payment->id} \"\" FIN2_B",
        $root, $childEnv
    );
    $fin2Deposits = App\Models\Transaction::where('wallet_id', $fin2Wallet->id)->where('category', 'deposit')->count();
    $fin2Avail = (string) $fin2Wallet->fresh()->available_balance;

    // FIN-09: concurrent partial refunds using different idempotency keys
    $fin9User = App\Models\User::create([
        'name' => 'FIN9 Refund User', 'email' => 'fin9@example.test', 'phone' => '+2348055558888',
        'password' => bcrypt('password'), 'role_id' => $fin1Role->id, 'is_active' => true,
    ]);
    $fin9Wallet = App\Models\Wallet::create([
        'user_id' => $fin9User->id, 'balance' => '5000.00', 'available_balance' => '4000.00',
        'currency' => 'NGN', 'status' => 'active',
    ]);
    $fin9Original = App\Models\Transaction::create([
        'wallet_id' => $fin9Wallet->id, 'amount' => '1000.00', 'balance_before' => '5000.00',
        'balance_after' => '4000.00', 'type' => 'debit', 'status' => 'completed',
        'category' => 'subscription', 'description' => 'Authorized refundable subscription debit',
        'reference' => 'FIN9_ORIGINAL',
    ]);
    [$fin9A, $fin9B] = runConcurrentPair(
        "php \"{$script}\" --worker refund 1 {$fin9User->id} 0 {$fin9Original->reference} FIN9_A 70000",
        "php \"{$script}\" --worker refund 2 {$fin9User->id} 0 {$fin9Original->reference} FIN9_B 70000",
        $root, $childEnv
    );
    $fin9Refunds = App\Models\Transaction::where('wallet_id', $fin9Wallet->id)->where('category', 'refund')->count();

    // FIN-11: confirmed payout success and confirmed failure reconciliation
    $fin11User = App\Models\User::create([
        'name' => 'FIN11 Reconcile User', 'email' => 'fin11@example.test', 'phone' => '+2348055559999',
        'password' => bcrypt('password'), 'role_id' => $fin1Role->id, 'is_active' => true,
    ]);
    App\Models\Driver::create(['user_id' => $fin11User->id, 'status' => 'active', 'has_vehicle' => true]);
    $fin11Wallet = App\Models\Wallet::create([
        'user_id' => $fin11User->id, 'balance' => '5000.00', 'available_balance' => '5000.00',
        'currency' => 'NGN', 'status' => 'active',
    ]);
    $fin11Dest = App\Models\PayoutDestination::create([
        'user_id' => $fin11User->id, 'bank_code' => '058', 'bank_name' => 'GTBank',
        'account_number_last4' => '1111', 'account_number_hash' => hash('sha256', '1234561111'),
        'account_name_verified' => 'FIN11 Reconcile User', 'verification_status' => 'verified',
        'provider' => 'paystack', 'provider_verification_reference' => 'NUBAN_FIN11',
        'recipient_code' => 'RCP_FIN11', 'verified_at' => now(), 'is_authorized' => true,
    ]);
    $fin11Payout = $txSvc->executePayoutReservation($fin11User->fresh(), 400000, 'FIN11_RESERVE', $fin11Dest->id);
    $fin11Success = $txSvc->reconcilePayout($fin11Payout['transaction_reference'], 'settled', $fin11Payout['transaction_reference'], 400000, 'NGN');
    $fin11SuccessRepeat = $txSvc->reconcilePayout($fin11Payout['transaction_reference'], 'settled', $fin11Payout['transaction_reference'], 400000, 'NGN');
    $fin11FailUser = App\Models\User::create([
        'name' => 'FIN11 Failure User', 'email' => 'fin11fail@example.test', 'phone' => '+2348055569999',
        'password' => bcrypt('password'), 'role_id' => $fin1Role->id, 'is_active' => true,
    ]);
    App\Models\Driver::create(['user_id' => $fin11FailUser->id, 'status' => 'active', 'has_vehicle' => true]);
    $fin11FailWallet = App\Models\Wallet::create([
        'user_id' => $fin11FailUser->id, 'balance' => '5000.00', 'available_balance' => '5000.00',
        'currency' => 'NGN', 'status' => 'active',
    ]);
    $fin11FailDest = App\Models\PayoutDestination::create([
        'user_id' => $fin11FailUser->id, 'bank_code' => '058', 'bank_name' => 'GTBank',
        'account_number_last4' => '9999', 'account_number_hash' => hash('sha256', '1234569999'),
        'account_name_verified' => 'FIN11 Failure User', 'verification_status' => 'verified',
        'provider' => 'paystack', 'provider_verification_reference' => 'NUBAN_FIN11_FAIL',
        'recipient_code' => 'RCP_FIN11_FAIL', 'verified_at' => now(), 'is_authorized' => true,
    ]);
    $fin11FailPayout = $txSvc->executePayoutReservation($fin11FailUser->fresh(), 400000, 'FIN11_FAIL_RESERVE', $fin11FailDest->id);
    $fin11Failed = $txSvc->reconcilePayout($fin11FailPayout['transaction_reference'], 'failed', $fin11FailPayout['transaction_reference'], 400000, 'NGN');
    $fin11FailedRepeat = $txSvc->reconcilePayout($fin11FailPayout['transaction_reference'], 'failed', $fin11FailPayout['transaction_reference'], 400000, 'NGN');
    $fin11FailAvail = (string) $fin11FailWallet->fresh()->available_balance;

    // FIN-03: concurrent duplicate professional job application
    $fin3Role = App\Models\Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
    $fin3User = App\Models\User::create([
        'name' => 'FIN3 Job Driver', 'email' => 'fin3@example.test', 'phone' => '+2348055580000',
        'password' => bcrypt('password'), 'role_id' => $fin3Role->id, 'is_active' => true,
    ]);
    $fin3Driver = App\Models\Driver::create(['user_id' => $fin3User->id, 'status' => 'active', 'has_vehicle' => false]);
    $fin3Driver->forceFill([
        'biometric_verified' => true,
        'operative_preferences' => json_encode(['service_category' => 'professional_hire']),
    ])->save();
    App\Models\DriverDocument::create([
        'driver_id' => $fin3Driver->id, 'document_type' => 'drivers_license',
        'file_path' => 'driver-documents/fin3-license.pdf', 'status' => 'approved',
        'is_verified' => true, 'expiry_date' => now()->addYear(),
    ]);
    App\Models\Guarantor::create([
        'driver_id' => $fin3Driver->id, 'full_name' => 'FIN3 Guarantor',
        'phone_number' => '+2348099999000', 'email' => 'fin3-guarantor@example.test',
        'employment_type' => 'corporate_employee', 'id_type' => 'nin',
        'id_number' => '12345678901', 'is_verified' => true,
    ]);
    $fin3Wallet = App\Models\Wallet::create([
        'user_id' => $fin3User->id, 'balance' => '5000.00', 'available_balance' => '5000.00',
        'currency' => 'NGN', 'status' => 'active',
    ]);
    $fin3Hirer = App\Models\Hirer::create(['user_id' => $hirerUser->id]);
    $fin3Job = App\Models\TransportJob::create([
        'hirer_id' => $fin3Hirer->id, 'title' => 'FIN3 Job', 'description' => 'D',
        'vehicle_type' => 'sedan', 'pickup_location' => 'VI', 'pickup_latitude' => 6.42,
        'pickup_longitude' => 3.42, 'pickup_time' => now()->addDay(),
        'dropoff_location' => 'Ikoyi', 'dropoff_latitude' => 6.45, 'dropoff_longitude' => 3.43,
        'amount' => 180000, 'status' => 'published',
    ]);
    $fin3Quote = $txSvc->issueQuote($fin3User->fresh(), 'open_job_application', (string) $fin3Job->id);
    [$fin3A, $fin3B] = runConcurrentPair(
        "php \"{$script}\" --worker job_apply 1 {$fin3User->id} {$fin3Job->id} {$fin3Quote['quote_id']} FIN3_SAME",
        "php \"{$script}\" --worker job_apply 2 {$fin3User->id} {$fin3Job->id} {$fin3Quote['quote_id']} FIN3_SAME",
        $root, $childEnv
    );
    $fin3Applications = App\Models\JobApplication::where('job_id', $fin3Job->id)->where('driver_id', $fin3Driver->id)->count();
    $fin3Debits = App\Models\Transaction::where('wallet_id', $fin3Wallet->id)->where('category', 'job_payment')->count();

    // FIN-12: same payout idempotency key with conflicting destination payload
    $fin12Role = App\Models\Role::firstOrCreate(['slug' => 'driver'], ['name' => 'Driver', 'description' => 'Driver']);
    $fin12User = App\Models\User::create([
        'name' => 'FIN12 Conflict User', 'email' => 'fin12@example.test', 'phone' => '+2348055570000',
        'password' => bcrypt('password'), 'role_id' => $fin12Role->id, 'is_active' => true,
    ]);
    App\Models\Driver::create(['user_id' => $fin12User->id, 'status' => 'active', 'has_vehicle' => true]);
    $fin12Wallet = App\Models\Wallet::create([
        'user_id' => $fin12User->id, 'balance' => '10000.00', 'available_balance' => '10000.00',
        'currency' => 'NGN', 'status' => 'active',
    ]);
    $fin12DestA = App\Models\PayoutDestination::create([
        'user_id' => $fin12User->id, 'bank_code' => '058', 'bank_name' => 'GTBank',
        'account_number_last4' => '1111', 'account_number_hash' => hash('sha256', '1234561111'),
        'account_name_verified' => 'FIN12 A', 'verification_status' => 'verified',
        'provider' => 'paystack', 'provider_verification_reference' => 'NUBAN_FIN12_A',
        'recipient_code' => 'RCP_FIN12_A', 'verified_at' => now(), 'is_authorized' => true,
    ]);
    $fin12DestB = App\Models\PayoutDestination::create([
        'user_id' => $fin12User->id, 'bank_code' => '057', 'bank_name' => 'Zenith',
        'account_number_last4' => '2222', 'account_number_hash' => hash('sha256', '1234562222'),
        'account_name_verified' => 'FIN12 B', 'verification_status' => 'verified',
        'provider' => 'paystack', 'provider_verification_reference' => 'NUBAN_FIN12_B',
        'recipient_code' => 'RCP_FIN12_B', 'verified_at' => now(), 'is_authorized' => true,
    ]);
    [$fin12A, $fin12B] = runConcurrentPair(
        "php \"{$script}\" --worker payout_reserve 1 {$fin12User->id} 0 \"\" FIN12_SHARED 400000,{$fin12DestA->id}",
        "php \"{$script}\" --worker payout_reserve 2 {$fin12User->id} 0 \"\" FIN12_SHARED 400000,{$fin12DestB->id}",
        $root, $childEnv
    );

    // Interrupted payout recovery. No live transfer is sent.
    $intUser = App\Models\User::create([
        'name' => 'INT Payout User', 'email' => 'intpayout@example.test', 'phone' => '+2348055580001',
        'password' => bcrypt('password'), 'role_id' => $fin1Role->id, 'is_active' => true,
    ]);
    App\Models\Driver::create(['user_id' => $intUser->id, 'status' => 'active', 'has_vehicle' => true]);
    $intWallet = App\Models\Wallet::create([
        'user_id' => $intUser->id, 'balance' => '8000.00', 'available_balance' => '8000.00',
        'currency' => 'NGN', 'status' => 'active',
    ]);
    $intDest = App\Models\PayoutDestination::create([
        'user_id' => $intUser->id, 'bank_code' => '058', 'bank_name' => 'GTBank',
        'account_number_last4' => '3333', 'account_number_hash' => hash('sha256', '1234563333'),
        'account_name_verified' => 'INT Payout User', 'verification_status' => 'verified',
        'provider' => 'paystack', 'provider_verification_reference' => 'NUBAN_INT',
        'recipient_code' => 'RCP_INT', 'verified_at' => now(), 'is_authorized' => true,
    ]);
    $beforeSubmit = $txSvc->executePayoutReservation($intUser->fresh(), 400000, 'INT_BEFORE', $intDest->id);
    $beforeRow = App\Models\DriverPayout::where('transfer_reference', $beforeSubmit['transaction_reference'])->first();
    $interruptBefore = $beforeRow
        && $beforeRow->submission_status === 'reserved'
        && (string) $intWallet->fresh()->available_balance === '4000.00';
    $beforeRow->forceFill(['submission_status' => 'submission_pending', 'submission_claimed_at' => now()])->save();
    $noCall = Mockery::mock(App\Services\PaystackTransferService::class);
    $noCall->shouldReceive('initiateTransfer')->never();
    app()->instance(App\Services\PaystackTransferService::class, $noCall);
    $claimedReplay = app(App\Services\CommercialTransactionService::class)->submitReservedPayout($beforeSubmit['transaction_reference']);
    $interruptClaimed = ($claimedReplay['idempotent_replay'] ?? false) === true
        && (string) $intWallet->fresh()->available_balance === '4000.00';

    $uncertainReserve = $txSvc->executePayoutReservation($intUser->fresh(), 100000, 'INT_UNCERTAIN', $intDest->id);
    $uncertainMock = Mockery::mock(App\Services\PaystackTransferService::class);
    $uncertainMock->shouldReceive('initiateTransfer')->once()->andReturn([
        'success' => false,
        'uncertain' => true,
        'message' => 'provider timeout before acknowledgement',
    ]);
    app()->instance(App\Services\PaystackTransferService::class, $uncertainMock);
    $uncertainResult = app(App\Services\CommercialTransactionService::class)->submitReservedPayout($uncertainReserve['transaction_reference']);
    $uncertainRow = App\Models\DriverPayout::where('transfer_reference', $uncertainReserve['transaction_reference'])->first();
    $interruptUncertain = ($uncertainResult['payout_status'] ?? '') === 'reconciliation_required'
        && $uncertainRow
        && $uncertainRow->submission_status === 'reconciliation_required'
        && $uncertainRow->transfer_reference === $uncertainReserve['transaction_reference']
        && (string) $intWallet->fresh()->available_balance === '3000.00';

    $ackReserve = $txSvc->executePayoutReservation($intUser->fresh(), 100000, 'INT_ACK', $intDest->id);
    $ackRow = App\Models\DriverPayout::where('transfer_reference', $ackReserve['transaction_reference'])->first();
    $ackRow->forceFill([
        'submission_status' => 'submission_pending',
        'provider_transfer_id' => 'TRF_STABLE_ACK',
        'provider_reference' => $ackRow->transfer_reference,
    ])->save();
    $ackMock = Mockery::mock(App\Services\PaystackTransferService::class);
    $ackMock->shouldReceive('initiateTransfer')->never();
    app()->instance(App\Services\PaystackTransferService::class, $ackMock);
    $ackReplay = app(App\Services\CommercialTransactionService::class)->submitReservedPayout($ackReserve['transaction_reference']);
    $ackRow->refresh();
    $interruptAck = ($ackReplay['idempotent_replay'] ?? false) === true
        && $ackRow->provider_transfer_id === 'TRF_STABLE_ACK'
        && $ackRow->provider_reference === $ackReserve['transaction_reference'];

    echo "ENGINE={$ver}\n";
    echo "RESTRICTED_USER={$cfg['user']}@{$cfg['host']}\n";
    echo "DISPOSABLE_DB={$dbName}\n";
    echo "FIN04={$f4a} | {$f4b} | BAL={$balFin04} | APPS={$appsFin04}\n";
    echo "FIN05={$f5a} | {$f5b} | TOTAL={$totFin05} | AVAIL={$availFin05}\n";
    echo "FIN06={$f6a} | {$f6b} | ACCEPTED_OVERLAP={$acceptedOverlap}\n";
    echo "FIN06X={$fin06xA} | {$fin06xB} | ACCEPTED={$fin06xAccepted} | DEBITS={$fin06xDebits} | CLEAR={$fin06xClear}\n";
    echo "FIN07={$fin07A} | {$fin07B} | DEBITS={$fin07Debits} | ENTITLEMENTS={$fin07Entitlements} | TOTAL={$fin07Total} | AVAIL={$fin07Avail}\n";
    echo "FIN07_DIFFERENT_KEYS={$fin07DiffA} | {$fin07DiffB} | DEBITS={$fin07DiffDebits} | ENTITLEMENTS={$fin07DiffEntitlements}\n";
    echo "FIN08={$fin08A} | {$fin08B} | DEBITS={$fin08Debits} | ENTITLEMENTS={$fin08Entitlements} | AVAIL={$fin08Avail}\n";
    echo "FIN01={$fin1A} | {$fin1B} | RESERVED_TXS={$fin1Reserved} | AVAIL={$fin1Avail}\n";
    echo "PROVIDER_CLAIM={$providerA} | {$providerB}\n";
    echo "INTERRUPT_BEFORE=" . ($interruptBefore ? 'RESERVED' : 'FAIL')
        . " | CLAIM_REPLAY=" . ($interruptClaimed ? 'HELD' : 'FAIL')
        . " | UNCERTAIN=" . ($interruptUncertain ? 'HELD' : 'FAIL')
        . " | ACK=" . ($interruptAck ? 'STABLE' : 'FAIL') . "\n";
    echo "FIN02={$fin2A} | {$fin2B} | DEPOSITS={$fin2Deposits} | AVAIL={$fin2Avail}\n";
    echo "FIN09={$fin9A} | {$fin9B} | REFUNDS={$fin9Refunds}\n";
    echo "FIN11_SUCCESS={$fin11Success['final_status']} | REPLAY={$fin11SuccessRepeat['final_status']} | FAIL={$fin11Failed['final_status']} | FAIL_REPLAY={$fin11FailedRepeat['final_status']} | FAIL_AVAIL={$fin11FailAvail}\n";
    echo "FIN12={$fin12A} | {$fin12B}\n";
    echo "FIN03={$fin3A} | {$fin3B} | APPLICATIONS={$fin3Applications} | DEBITS={$fin3Debits}\n";

    $pass = (
        $balFin04 === '50.00'
        && $appsFin04 === 1
        && $totFin05 === '2000.00'
        && $availFin05 === '500.00'
        && $acceptedOverlap === 1
        && $fin06xAccepted === 1
        && $fin06xDebits <= 1
        && $fin06xClear === 'APPROVED'
        && (str_contains($fin06xA . $fin06xB, 'SCHEDULE_CONFLICT'))
        && $fin07Debits === 1
        && $fin07Entitlements === 1
        && $fin07Total === '4000.00'
        && $fin07Avail === '2000.00'
        && str_contains($fin07A, 'APPROVED')
        && str_contains($fin07B, 'APPROVED')
        && !str_contains($fin07A . $fin07B, 'IDEMPOTENCY_CONFLICT')
        && $fin07DiffDebits === 1
        && $fin07DiffEntitlements === 1
        && str_contains($fin07DiffA . $fin07DiffB, 'OVERLAPPING_SUBSCRIPTION_NOT_PERMITTED')
        && $fin08Debits <= 1
        && $fin08Entitlements <= 1
        && (float) $fin08Avail >= 0
        && $fin1Reserved === 1
        && (float) $fin1Avail === 1000.00
        && $fin2Deposits === 1
        && (float) $fin2Avail === 1500.00
        && $fin9Refunds === 1
        && ($fin11Success['final_status'] ?? '') === 'completed'
        && ($fin11SuccessRepeat['idempotent_replay'] ?? false) === true
        && ($fin11Failed['final_status'] ?? '') === 'failed'
        && ($fin11FailedRepeat['idempotent_replay'] ?? false) === true
        && (float) $fin11FailAvail === 5000.00
        && (str_contains($fin12A, 'APPROVED') || str_contains($fin12B, 'APPROVED'))
        && (str_contains($fin12A, 'IDEMPOTENCY_CONFLICT') || str_contains($fin12B, 'IDEMPOTENCY_CONFLICT'))
        && $fin3Applications === 1
        && $fin3Debits <= 1
        && (
            (str_contains($providerA, 'APPROVED') && str_contains($providerB, 'REPLAY'))
            || (str_contains($providerB, 'APPROVED') && str_contains($providerA, 'REPLAY'))
        )
        && $interruptBefore
        && $interruptClaimed
        && $interruptUncertain
        && $interruptAck
    );
    echo 'RESTRICTED_CONCURRENCY_STATUS=' . ($pass ? 'PASS' : 'FAIL') . "\n";
    exit($pass ? 0 : 1);
} catch (Throwable $e) {
    echo "RESTRICTED_CONCURRENCY_STATUS=ERROR\n" . $e->getMessage() . "\n";
    exit(1);
} finally {
    if ($created && isset($pdo)) {
        $pdo->exec("DROP DATABASE `{$dbName}`");
    }
}
