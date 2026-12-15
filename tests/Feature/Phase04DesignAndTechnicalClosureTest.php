<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Driver;
use App\Models\DriverDocument;
use App\Models\Hirer;
use App\Models\Role;
use App\Models\User;
use App\Services\DriverEligibilityService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Phase 04 Design System & Technical Closure Regression Suite.
 */
class Phase04DesignAndTechnicalClosureTest extends TestCase
{
    use RefreshDatabase;

    protected function makeUser(string $roleSlug): User
    {
        $role = Role::firstOrCreate(
            ['slug' => $roleSlug],
            ['name' => ucfirst($roleSlug), 'description' => $roleSlug]
        );

        return User::create([
            'name' => 'P04 ' . ucfirst($roleSlug),
            'email' => uniqid('p04_' . $roleSlug . '_') . '@example.test',
            'phone' => '+23480' . random_int(10000000, 99999999),
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'is_active' => true,
        ]);
    }

    public function test_schedule_aware_conflict_allows_working_today_when_booking_is_next_week(): void
    {
        $driverUser = $this->makeUser('driver');
        $driver = Driver::create(['user_id' => $driverUser->id, 'status' => 'active', 'has_vehicle' => true]);
        $hirerUser = $this->makeUser('hirer');
        $hirer = Hirer::create(['user_id' => $hirerUser->id]);

        Booking::create([
            'hirer_id' => $hirer->id,
            'driver_id' => $driver->id,
            'title' => 'Next Week Airport Transfer',
            'vehicle_type' => 'sedan',
            'booking_mode' => 'direct',
            'status' => 'accepted',
            'pickup_location' => 'VI',
            'pickup_latitude' => 6.4281,
            'pickup_longitude' => 3.4219,
            'dropoff_location' => 'MMIA',
            'dropoff_latitude' => 6.5774,
            'dropoff_longitude' => 3.3212,
            'pickup_time' => now()->addDays(7),
            'start_date' => now()->addDays(7),
            'end_date' => now()->addDays(7)->addHours(2),
            'agreed_rate' => 25000,
        ]);

        $svc = app(DriverEligibilityService::class);

        // Today: NOT blocked by next week's booking
        $this->assertFalse($svc->hasActiveAssignment($driver->id));

        // Overlapping next week's window: BLOCKED
        $this->assertTrue($svc->hasActiveAssignment(
            $driver->id,
            now()->addDays(7)->addMinutes(30),
            now()->addDays(7)->addHours(3)
        ));
    }

    public function test_private_document_migration_rejects_path_traversal(): void
    {
        Storage::fake('local');
        Storage::fake('public');

        $user = $this->makeUser('driver');
        $driver = Driver::create(['user_id' => $user->id, 'status' => 'active']);

        DriverDocument::create([
            'driver_id' => $driver->id,
            'document_type' => 'drivers_license',
            'file_path' => '../.env',
            'expiry_date' => now()->addYear(),
            'status' => 'pending',
        ]);

        $exitCode = Artisan::call('app:migrate-private-documents', ['--dry-run' => true]);
        $this->assertSame(1, $exitCode);
    }

    public function test_phase04_mobile_design_tokens_and_shared_components_exist_with_brand_and_accessibility_standards(): void
    {
        $tokensPath = base_path('mobile/src/theme/tokens.js');
        $paymentSheetPath = base_path('mobile/src/components/ContextualPaymentSheet.js');
        $prefSelectorPath = base_path('mobile/src/components/ServicePreferenceSelector.js');
        $progressCardPath = base_path('mobile/src/components/QualificationProgressCard.js');

        $this->assertFileExists($tokensPath);
        $this->assertFileExists($paymentSheetPath);
        $this->assertFileExists($prefSelectorPath);
        $this->assertFileExists($progressCardPath);

        $tokensContent = file_get_contents($tokensPath);
        $this->assertStringContainsString('#008751', $tokensContent);
        $this->assertStringContainsString('minTouchTarget: 48', $tokensContent);
    }
}
