<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Driver;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class AdminRideBookingController extends Controller
{
    /**
     * Get all ride bookings with filters, search, and metrics.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Booking::with([
            'hirer.user',
            'driver.user',
            'driver.vehicle'
        ]);

        // Status Filter
        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        // Mode Filter (defaults to ride modes, but allows all)
        if ($request->filled('mode') && $request->mode !== 'all') {
            $query->where('booking_mode', $request->mode);
        }

        // Vehicle Type Filter
        if ($request->filled('vehicle_type') && $request->vehicle_type !== 'all') {
            $query->where('vehicle_type', $request->vehicle_type);
        }

        // Ride Preferences Filter (queries JSON special_requirements)
        if ($request->filled('preference')) {
            $pref = $request->preference;
            $query->where(function ($q) use ($pref) {
                $q->where("special_requirements->preferences->{$pref}", true)
                  ->orWhere("special_requirements->{$pref}", true);
            });
        }

        // Keyword Search (passenger name/phone, driver name/phone, pickup, dropoff, id)
        if ($request->filled('search')) {
            $search = trim($request->search);
            $query->where(function ($q) use ($search) {
                $q->where('id', $search)
                  ->orWhere('pickup_location', 'like', "%{$search}%")
                  ->orWhere('dropoff_location', 'like', "%{$search}%")
                  ->orWhereHas('hirer.user', function ($uq) use ($search) {
                      $uq->where('name', 'like', "%{$search}%")
                         ->orWhere('email', 'like', "%{$search}%")
                         ->orWhere('phone', 'like', "%{$search}%");
                  })
                  ->orWhereHas('driver.user', function ($dq) use ($search) {
                      $dq->where('name', 'like', "%{$search}%")
                         ->orWhere('email', 'like', "%{$search}%")
                         ->orWhere('phone', 'like', "%{$search}%");
                  });
            });
        }

        // Pagination
        $perPage = (int) $request->input('per_page', 15);
        $bookings = $query->orderBy('created_at', 'desc')->paginate($perPage);

        // Format for admin presentation
        $formattedBookings = $bookings->through(function ($booking) {
            $spec = is_array($booking->special_requirements) ? $booking->special_requirements : (json_decode($booking->special_requirements, true) ?: []);
            $prefs = $spec['preferences'] ?? $spec['ride_preferences'] ?? [];

            return [
                'id' => $booking->id,
                'booking_mode' => $booking->booking_mode ?: 'trip',
                'title' => $booking->title,
                'status' => $booking->status,
                'vehicle_type' => $booking->vehicle_type ?: 'standard',
                'pickup_location' => $booking->pickup_location,
                'pickup_latitude' => $booking->pickup_latitude,
                'pickup_longitude' => $booking->pickup_longitude,
                'dropoff_location' => $booking->dropoff_location,
                'dropoff_latitude' => $booking->dropoff_latitude,
                'dropoff_longitude' => $booking->dropoff_longitude,
                'pickup_time' => $booking->pickup_time ? $booking->pickup_time->toIso8601String() : null,
                'agreed_rate' => (float) $booking->agreed_rate,
                'offer_price' => (float) ($booking->offer_price ?? $booking->agreed_rate),
                'pricing_type' => $booking->pricing_type,
                'payment_method' => $booking->payment_method ?: 'escrow',
                'stops' => $booking->stops ?: [],
                'notes' => $booking->notes,
                'security_pin' => $booking->security_pin,
                'created_at' => $booking->created_at ? $booking->created_at->toIso8601String() : null,
                'accepted_at' => $booking->accepted_at ? $booking->accepted_at->toIso8601String() : null,
                'started_at' => $booking->started_at ? $booking->started_at->toIso8601String() : null,
                'completed_at' => $booking->completed_at ? $booking->completed_at->toIso8601String() : null,
                'cancelled_at' => $booking->cancelled_at ? $booking->cancelled_at->toIso8601String() : null,
                'cancellation_reason' => $booking->cancellation_reason,
                // Ride Preferences
                'ride_preferences' => [
                    'ac' => (bool) ($prefs['ac'] ?? $spec['air_conditioning'] ?? false),
                    'quiet' => (bool) ($prefs['quiet'] ?? $spec['quiet_ride'] ?? false),
                    'petFriendly' => (bool) ($prefs['petFriendly'] ?? $spec['pet_friendly'] ?? false),
                    'femaleDriverOnly' => (bool) ($prefs['femaleDriverOnly'] ?? $spec['female_driver_only'] ?? false),
                    'corporateAccount' => (bool) ($prefs['corporateAccount'] ?? $spec['corporate_account'] ?? false),
                ],
                // Passenger Info
                'passenger' => [
                    'id' => $booking->hirer?->user?->id,
                    'name' => $booking->hirer?->user?->name ?: 'Guest Passenger',
                    'email' => $booking->hirer?->user?->email,
                    'phone' => $booking->hirer?->user?->phone ?: 'N/A',
                    'avatar' => $booking->hirer?->user?->avatar,
                    'company_name' => $booking->hirer?->company_name,
                ],
                // Assigned Driver Info
                'driver' => $booking->driver ? [
                    'id' => $booking->driver->id,
                    'user_id' => $booking->driver->user_id,
                    'name' => $booking->driver->user?->name ?: 'Assigned Driver',
                    'email' => $booking->driver->user?->email,
                    'phone' => $booking->driver->user?->phone ?: 'N/A',
                    'avatar' => $booking->driver->user?->avatar,
                    'rating' => (float) ($booking->driver->rating ?? 5.0),
                    'verification_status' => $booking->driver->verification_status,
                    'vehicle' => $booking->driver->vehicle ? [
                        'make' => $booking->driver->vehicle->make,
                        'model' => $booking->driver->vehicle->model,
                        'plate_number' => $booking->driver->vehicle->plate_number,
                        'color' => $booking->driver->vehicle->color,
                    ] : null,
                ] : null,
            ];
        });

        // Calculate summary metrics
        $metrics = $this->calculateMetrics();

        return response()->json([
            'success' => true,
            'data' => $formattedBookings,
            'metrics' => $metrics,
        ]);
    }

    /**
     * Get summary metrics for the ride bookings dashboard.
     */
    public function metrics(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->calculateMetrics(),
        ]);
    }

    private function calculateMetrics(): array
    {
        $now = Carbon::now();
        $startOfDay = $now->copy()->startOfDay();

        $totalRides = Booking::count();
        $activeTrips = Booking::whereIn('status', ['accepted', 'in_progress', 'started'])->count();
        $pendingDispatch = Booking::where('status', 'pending')->count();
        $completedRides = Booking::where('status', 'completed')->count();
        $cancelledRides = Booking::where('status', 'cancelled')->count();
        $todayRides = Booking::where('created_at', '>=', $startOfDay)->count();
        
        $totalGmv = (float) Booking::where('status', 'completed')->sum('agreed_rate');
        $todayGmv = (float) Booking::where('status', 'completed')->where('created_at', '>=', $startOfDay)->sum('agreed_rate');

        return [
            'total_rides' => $totalRides,
            'active_trips' => $activeTrips,
            'pending_dispatch' => $pendingDispatch,
            'completed_rides' => $completedRides,
            'cancelled_rides' => $cancelledRides,
            'today_rides' => $todayRides,
            'total_gmv' => $totalGmv,
            'today_gmv' => $todayGmv,
        ];
    }

    /**
     * Get detailed info for a single ride booking.
     */
    public function show($id): JsonResponse
    {
        $booking = Booking::with([
            'hirer.user',
            'driver.user',
            'driver.vehicle',
            'driver.documents'
        ])->find($id);

        if (!$booking) {
            return response()->json([
                'success' => false,
                'message' => 'Ride booking not found',
            ], 404);
        }

        $spec = is_array($booking->special_requirements) ? $booking->special_requirements : (json_decode($booking->special_requirements, true) ?: []);
        $prefs = $spec['preferences'] ?? $spec['ride_preferences'] ?? [];

        return response()->json([
            'success' => true,
            'data' => [
                'id' => $booking->id,
                'booking_mode' => $booking->booking_mode ?: 'trip',
                'title' => $booking->title,
                'status' => $booking->status,
                'vehicle_type' => $booking->vehicle_type ?: 'standard',
                'pickup_location' => $booking->pickup_location,
                'pickup_latitude' => $booking->pickup_latitude,
                'pickup_longitude' => $booking->pickup_longitude,
                'dropoff_location' => $booking->dropoff_location,
                'dropoff_latitude' => $booking->dropoff_latitude,
                'dropoff_longitude' => $booking->dropoff_longitude,
                'pickup_time' => $booking->pickup_time ? $booking->pickup_time->toIso8601String() : null,
                'distance_km' => $booking->distance_km,
                'agreed_rate' => (float) $booking->agreed_rate,
                'offer_price' => (float) ($booking->offer_price ?? $booking->agreed_rate),
                'pricing_type' => $booking->pricing_type,
                'payment_method' => $booking->payment_method ?: 'escrow',
                'stops' => $booking->stops ?: [],
                'notes' => $booking->notes,
                'security_pin' => $booking->security_pin,
                'created_at' => $booking->created_at ? $booking->created_at->toIso8601String() : null,
                'accepted_at' => $booking->accepted_at ? $booking->accepted_at->toIso8601String() : null,
                'started_at' => $booking->started_at ? $booking->started_at->toIso8601String() : null,
                'completed_at' => $booking->completed_at ? $booking->completed_at->toIso8601String() : null,
                'cancelled_at' => $booking->cancelled_at ? $booking->cancelled_at->toIso8601String() : null,
                'cancellation_reason' => $booking->cancellation_reason,
                'ride_preferences' => [
                    'ac' => (bool) ($prefs['ac'] ?? $spec['air_conditioning'] ?? false),
                    'quiet' => (bool) ($prefs['quiet'] ?? $spec['quiet_ride'] ?? false),
                    'petFriendly' => (bool) ($prefs['petFriendly'] ?? $spec['pet_friendly'] ?? false),
                    'femaleDriverOnly' => (bool) ($prefs['femaleDriverOnly'] ?? $spec['female_driver_only'] ?? false),
                    'corporateAccount' => (bool) ($prefs['corporateAccount'] ?? $spec['corporate_account'] ?? false),
                ],
                'passenger' => [
                    'id' => $booking->hirer?->user?->id,
                    'name' => $booking->hirer?->user?->name ?: 'Guest Passenger',
                    'email' => $booking->hirer?->user?->email,
                    'phone' => $booking->hirer?->user?->phone ?: 'N/A',
                    'avatar' => $booking->hirer?->user?->avatar,
                    'company_name' => $booking->hirer?->company_name,
                ],
                'driver' => $booking->driver ? [
                    'id' => $booking->driver->id,
                    'user_id' => $booking->driver->user_id,
                    'name' => $booking->driver->user?->name ?: 'Assigned Driver',
                    'email' => $booking->driver->user?->email,
                    'phone' => $booking->driver->user?->phone ?: 'N/A',
                    'avatar' => $booking->driver->user?->avatar,
                    'rating' => (float) ($booking->driver->rating ?? 5.0),
                    'verification_status' => $booking->driver->verification_status,
                    'vehicle' => $booking->driver->vehicle,
                ] : null,
            ],
        ]);
    }

    /**
     * Update booking status (cancel, mark complete, etc.)
     */
    public function updateStatus(Request $request, $id): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'status' => 'required|in:pending,accepted,in_progress,completed,cancelled',
            'reason' => 'nullable|string|max:500',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'errors' => $validator->errors(),
            ], 422);
        }

        $booking = Booking::find($id);
        if (!$booking) {
            return response()->json([
                'success' => false,
                'message' => 'Ride booking not found',
            ], 404);
        }

        $newStatus = $request->input('status');
        $booking->status = $newStatus;

        if ($newStatus === 'completed') {
            $booking->completed_at = Carbon::now();
        } elseif ($newStatus === 'cancelled') {
            $booking->cancelled_at = Carbon::now();
            $booking->cancellation_reason = $request->input('reason', 'Cancelled by Administrator');
        } elseif ($newStatus === 'accepted') {
            $booking->accepted_at = Carbon::now();
        } elseif ($newStatus === 'in_progress') {
            $booking->started_at = Carbon::now();
        }

        $booking->save();

        return response()->json([
            'success' => true,
            'message' => "Ride booking #{$booking->id} status updated to {$newStatus}.",
            'data' => $booking,
        ]);
    }

    /**
     * Assign a driver to a pending ride booking.
     */
    public function assignDriver(Request $request, $id): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'driver_id' => 'required|exists:drivers,id',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'errors' => $validator->errors(),
            ], 422);
        }

        $booking = Booking::find($id);
        if (!$booking) {
            return response()->json([
                'success' => false,
                'message' => 'Ride booking not found',
            ], 404);
        }

        $driver = Driver::with('user')->find($request->driver_id);
        if (!$driver) {
            return response()->json([
                'success' => false,
                'message' => 'Driver not found',
            ], 404);
        }

        $booking->driver_id = $driver->id;
        $booking->status = 'accepted';
        $booking->accepted_at = Carbon::now();
        $booking->save();

        return response()->json([
            'success' => true,
            'message' => "Driver {$driver->user?->name} successfully dispatched to Ride #{$booking->id}.",
            'data' => $booking->load(['driver.user', 'hirer.user']),
        ]);
    }

    /**
     * Get verified drivers available for dispatch.
     */
    public function getAvailableDrivers(Request $request): JsonResponse
    {
        $drivers = Driver::with(['user', 'vehicle'])
            ->where('verification_status', 'verified')
            ->orderBy('rating', 'desc')
            ->take(50)
            ->get()
            ->map(function ($d) {
                return [
                    'id' => $d->id,
                    'name' => $d->user?->name ?: "Driver #{$d->id}",
                    'phone' => $d->user?->phone ?: 'N/A',
                    'rating' => (float) ($d->rating ?? 5.0),
                    'total_trips' => (int) ($d->total_trips ?? 0),
                    'is_online' => (bool) ($d->is_online ?? false),
                    'vehicle' => $d->vehicle ? "{$d->vehicle->make} {$d->vehicle->model} ({$d->vehicle->plate_number})" : 'No vehicle',
                ];
            });

        return response()->json([
            'success' => true,
            'data' => $drivers,
        ]);
    }
}
