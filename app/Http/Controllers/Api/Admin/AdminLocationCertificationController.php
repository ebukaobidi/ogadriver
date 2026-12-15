<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Driver;
use App\Models\DriverLocation;
use App\Models\LocationCertification;
use App\Models\ActivatedLocation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

/**
 * Admin: driver location certification & service-area feeds used by the
 * LocationCertification panel, plus the platform audit-log (list + CSV export).
 */
class AdminLocationCertificationController extends Controller
{
    /**
     * GET /admin/drivers/{driver}/location-certification
     */
    public function showCertification(Request $request, $driverId): JsonResponse
    {
        $driver = Driver::find($driverId);
        if (!$driver) {
            return response()->json(['success' => false, 'message' => 'Driver not found'], 404);
        }

        $certification = LocationCertification::where('driver_id', $driver->id)
            ->orderByDesc('id')
            ->first();

        return response()->json([
            'success' => true,
            'certification' => $certification ? [
                'id' => $certification->id,
                'driver_id' => $certification->driver_id,
                'address' => $certification->address,
                'address_verified' => (bool) $certification->address_verified,
                'geo_match' => (bool) $certification->geo_match,
                'confidence_score' => $certification->confidence_score,
                'recommendations' => $certification->recommendations,
                'certified_at' => $certification->certified_at?->toIso8601String(),
            ] : null,
        ]);
    }

    /**
     * POST /admin/drivers/{driver}/location-certification — run certification
     */
    public function certify(Request $request, $driverId): JsonResponse
    {
        $driver = Driver::find($driverId);
        if (!$driver) {
            return response()->json(['success' => false, 'message' => 'Driver not found'], 404);
        }

        $address = $request->input('address', $driver->residence_address);
        $coordinates = $request->input('coordinates');

        // Accept {lat,lng}, [lat,lng] or {latitude,longitude}
        if (is_array($coordinates)) {
            if (!isset($coordinates['lat']) && isset($coordinates['latitude'])) {
                $coordinates['lat'] = $coordinates['latitude'];
            }
            if (!isset($coordinates['lng']) && isset($coordinates['longitude'])) {
                $coordinates['lng'] = $coordinates['longitude'];
            }
        }

        if (!$address || !is_array($coordinates) || !isset($coordinates['lat'], $coordinates['lng'])) {
            return response()->json([
                'success' => false,
                'message' => 'Certification requires the driver address and home coordinates. Set them on the driver profile first.',
            ], 422);
        }

        $result = app(\App\Services\GuarantorVerificationService::class)
            ->performLocationCertification((int) $driver->id, (string) $address, [
                'lat' => (float) $coordinates['lat'],
                'lng' => (float) $coordinates['lng'],
            ]);

        return response()->json($result);
    }

    /**
     * GET /admin/drivers/{driver}/location-history — recent GPS breadcrumbs
     */
    public function locationHistory(Request $request, $driverId): JsonResponse
    {
        $driver = Driver::find($driverId);
        if (!$driver) {
            return response()->json(['success' => false, 'message' => 'Driver not found'], 404);
        }

        if (!Schema::hasTable('driver_locations')) {
            return response()->json(['success' => true, 'location_history' => []]);
        }

        $history = DriverLocation::where('driver_id', $driver->id)
            ->orderByDesc('recorded_at')
            ->limit(50)
            ->get()
            ->map(fn ($loc) => [
                'id' => $loc->id,
                'latitude' => (float) $loc->latitude,
                'longitude' => (float) $loc->longitude,
                'address' => $loc->address,
                'city' => $loc->city,
                'state' => $loc->state,
                'status' => $loc->status,
                'recorded_at' => $loc->recorded_at ? $loc->recorded_at->toIso8601String() : null,
            ]);

        return response()->json([
            'success' => true,
            'location_history' => $history,
        ]);
    }

    /**
     * GET /admin/service-areas — activated launch zones with live driver counts
     */
    public function serviceAreas(Request $request): JsonResponse
    {
        if (!Schema::hasTable('activated_locations')) {
            return response()->json(['success' => true, 'service_areas' => []]);
        }

        $areas = ActivatedLocation::with(['state', 'city'])
            ->orderBy('name')
            ->get()
            ->map(fn ($area) => [
                'id' => $area->id,
                'name' => $area->name,
                'state_id' => $area->state_id,
                'city_id' => $area->city_id,
                'state_name' => $area->state?->name ?? $area->state?->state_name ?? null,
                'is_ride_active' => (bool) $area->is_ride_active,
                'is_hire_active' => (bool) $area->is_hire_active,
                'ride_driver_count' => (int) $area->ride_driver_count,
                'hire_driver_count' => (int) $area->hire_driver_count,
                'min_threshold' => (int) $area->min_threshold,
                'manual_override' => (bool) $area->manual_override,
            ]);

        return response()->json([
            'success' => true,
            'service_areas' => $areas,
        ]);
    }

    /**
     * GET /admin/audit-logs — paginated platform audit trail.
     * Reads Spatie's activity_log when available; otherwise returns an empty
     * page so the UI stays functional.
     */
    public function auditLogs(Request $request): JsonResponse
    {
        $page = $this->activityQuery($request, 25);

        return response()->json([
            'success' => true,
            'logs' => $page,
        ]);
    }

    /**
     * GET /admin/audit-logs/export — CSV download of the filtered audit trail
     */
    public function exportAuditLogs(Request $request): \Symfony\Component\HttpFoundation\StreamedResponse
    {
        $rows = [];
        if (class_exists(\Spatie\Activitylog\Models\Activity::class) && Schema::hasTable('activity_log')) {
            $query = \Spatie\Activitylog\Models\Activity::query()->orderByDesc('id')->limit(5000);
            if ($request->filled('action')) {
                $query->where('event', $request->input('action'));
            }
            if ($request->filled('user_id')) {
                $query->where('causer_id', $request->input('user_id'));
            }
            if ($request->filled('start_date')) {
                $query->where('created_at', '>=', $request->input('start_date') . ' 00:00:00');
            }
            if ($request->filled('end_date')) {
                $query->where('created_at', '<=', $request->input('end_date') . ' 23:59:59');
            }
            $rows = $query->get()->map(fn ($a) => [
                $a->id,
                $a->log_name,
                $a->event,
                $a->description,
                $a->causer_id,
                optional($a->created_at)->toDateTimeString(),
            ])->toArray();
        }

        $filename = 'audit-logs-' . now()->format('Y-m-d') . '.csv';

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['ID', 'Log', 'Event', 'Description', 'User ID', 'Created At']);
            foreach ($rows as $row) {
                fputcsv($out, $row);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv']);
    }

    /**
     * Shared filtered/paginated activity query → paginator-shaped array.
     */
    protected function activityQuery(Request $request, int $perPage): array
    {
        if (class_exists(\Spatie\Activitylog\Models\Activity::class) && Schema::hasTable('activity_log')) {
            try {
                $query = \Spatie\Activitylog\Models\Activity::query()->with('causer');

                if ($request->filled('action')) {
                    $query->where('event', $request->input('action'));
                }
                if ($request->filled('user_id')) {
                    $query->where('causer_id', $request->input('user_id'));
                }
                if ($request->filled('search')) {
                    $term = '%' . $request->input('search') . '%';
                    $query->where(function ($q) use ($term) {
                        $q->where('description', 'like', $term)
                            ->orWhere('log_name', 'like', $term);
                    });
                }
                if ($request->filled('start_date')) {
                    $query->where('created_at', '>=', $request->input('start_date') . ' 00:00:00');
                }
                if ($request->filled('end_date')) {
                    $query->where('created_at', '<=', $request->input('end_date') . ' 23:59:59');
                }

                $logs = $query->orderByDesc('id')->paginate($perPage);

                return [
                    'data' => collect($logs->items())->map(fn ($a) => [
                        'id' => $a->id,
                        'log_name' => $a->log_name,
                        'event' => $a->event,
                        'description' => $a->description,
                        'causer_id' => $a->causer_id,
                        'causer' => $a->causer ? [
                            'id' => $a->causer->id,
                            'name' => $a->causer->name ?? null,
                            'email' => $a->causer->email ?? null,
                        ] : null,
                        'properties' => $a->properties,
                        'created_at' => optional($a->created_at)->toIso8601String(),
                    ])->all(),
                    'current_page' => $logs->currentPage(),
                    'last_page' => $logs->lastPage(),
                    'per_page' => $logs->perPage(),
                    'total' => $logs->total(),
                ];
            } catch (\Throwable $e) {
                \Log::warning('audit-logs query failed: ' . $e->getMessage());
            }
        }

        return ['data' => [], 'current_page' => 1, 'last_page' => 1, 'per_page' => $perPage, 'total' => 0];
    }
}
