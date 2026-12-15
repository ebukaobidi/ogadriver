<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use App\Models\State;
use App\Models\City;
use App\Models\Driver;
use App\Models\ActivatedLocation;

class LaunchZoneService
{
    public const MIN_DRIVERS_FOR_LAUNCH = 10;

    /**
     * Calculate and sync driver density across all locations for Ride & Hire modes.
     * Enforces the 10-driver threshold per state, city, or town before auto-launching.
     */
    public function syncDriverDensity(): array
    {
        $states = State::all();
        $synced = [];

        foreach ($states as $state) {
            // Count verified drivers in State
            $rideCount = Driver::where('state_id', $state->id)
                ->where('is_verified', true)
                ->where('has_vehicle', true)
                ->count();

            $hireCount = Driver::where('state_id', $state->id)
                ->where('is_verified', true)
                ->count();

            $stateLoc = ActivatedLocation::firstOrCreate(
                ['state_id' => $state->id, 'city_id' => null],
                ['name' => $state->name, 'min_threshold' => self::MIN_DRIVERS_FOR_LAUNCH]
            );

            $threshold = max(self::MIN_DRIVERS_FOR_LAUNCH, (int) ($stateLoc->min_threshold ?: self::MIN_DRIVERS_FOR_LAUNCH));
            $stateLoc->min_threshold = $threshold;

            // Auto-activate only when >= 10 drivers threshold is met (unless admin manual override is set)
            if (!$stateLoc->manual_override) {
                $stateLoc->is_ride_active = ($rideCount >= $threshold);
                $stateLoc->is_hire_active = ($hireCount >= $threshold);
            }

            $stateLoc->ride_driver_count = $rideCount;
            $stateLoc->hire_driver_count = $hireCount;
            $stateLoc->save();

            $synced[] = $stateLoc;

            // Cities / Towns under this state
            $cities = City::where('state_id', $state->id)->get();
            foreach ($cities as $city) {
                $cityRideCount = Driver::where('city_id', $city->id)
                    ->where('is_verified', true)
                    ->where('has_vehicle', true)
                    ->count();

                $cityHireCount = Driver::where('city_id', $city->id)
                    ->where('is_verified', true)
                    ->count();

                $cityLoc = ActivatedLocation::firstOrCreate(
                    ['state_id' => $state->id, 'city_id' => $city->id],
                    ['name' => $city->name, 'min_threshold' => self::MIN_DRIVERS_FOR_LAUNCH]
                );

                $cityThreshold = max(self::MIN_DRIVERS_FOR_LAUNCH, (int) ($cityLoc->min_threshold ?: self::MIN_DRIVERS_FOR_LAUNCH));
                $cityLoc->min_threshold = $cityThreshold;

                if (!$cityLoc->manual_override) {
                    $cityLoc->is_ride_active = ($cityRideCount >= $cityThreshold);
                    $cityLoc->is_hire_active = ($cityHireCount >= $cityThreshold);
                }

                $cityLoc->ride_driver_count = $cityRideCount;
                $cityLoc->hire_driver_count = $cityHireCount;
                $cityLoc->save();
            }
        }

        Cache::forget('active_locations_data');
        Cache::forget('active_locations_ride');
        Cache::forget('active_locations_hire');
        Cache::forget('active_locations_all');
        return $synced;
    }

    /**
     * Get active locations for dropdowns and search components.
     * Mode can be 'ride', 'hire', or 'all'.
     */
    public function getActiveLocations(string $mode = 'all'): array
    {
        return Cache::remember("active_locations_{$mode}", 300, function () use ($mode) {
            if (ActivatedLocation::count() === 0) {
                $this->syncDriverDensity();
            }

            $query = ActivatedLocation::with(['state', 'city']);

            if ($mode === 'ride') {
                $query->where('is_ride_active', true);
            } elseif ($mode === 'hire') {
                $query->where('is_hire_active', true);
            } else {
                $query->where(function ($q) {
                    $q->where('is_ride_active', true)->orWhere('is_hire_active', true);
                });
            }

            return $query->orderByDesc('ride_driver_count')->get()->toArray();
        });
    }

    /**
     * Admin method to manually toggle location activation for Ride or Hire.
     */
    public function toggleActivation(int $stateId, ?int $cityId, string $serviceType, bool $status): ActivatedLocation
    {
        $location = ActivatedLocation::firstOrCreate(
            ['state_id' => $stateId, 'city_id' => $cityId],
            ['name' => $cityId ? (City::find($cityId)?->name ?? 'City') : (State::find($stateId)?->name ?? 'State')]
        );

        if ($serviceType === 'ride') {
            $location->is_ride_active = $status;
        } elseif ($serviceType === 'hire') {
            $location->is_hire_active = $status;
        }

        $location->manual_override = true;
        $location->save();

        Cache::forget('active_locations_data');
        Cache::forget('active_locations_ride');
        Cache::forget('active_locations_hire');
        Cache::forget('active_locations_all');

        return $location;
    }

    /**
     * Get complete launch zone status report for Admin Panel.
     */
    public function getAdminLocationReport(): array
    {
        $this->syncDriverDensity();

        $locations = ActivatedLocation::with(['state', 'city'])->orderBy('ride_driver_count', 'desc')->get();

        return [
            'total_states_active_ride' => ActivatedLocation::whereNull('city_id')->where('is_ride_active', true)->count(),
            'total_states_active_hire' => ActivatedLocation::whereNull('city_id')->where('is_hire_active', true)->count(),
            'locations' => $locations,
        ];
    }
}
