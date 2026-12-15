<?php

namespace App\Http\Controllers\Api\Partner;

use App\Events\BookingStatusUpdated;
use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Hirer;
use App\Models\User;
use App\Services\StayportBridgeService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class StayportPartnerController extends Controller
{
    /**
     * Verify the partner secret from headers or request
     */
    protected function verifySecret(Request $request): bool
    {
        $secret = $request->header('X-Stayport-Partner-Secret') 
            ?: $request->header('X-Partner-Secret') 
            ?: $request->bearerToken() 
            ?: $request->input('partner_secret');

        $expected = (string) (config('services.stayport.partner_secret') ?: env('OGADRIVER_PARTNER_SECRET', ''));

        return !empty($expected) && !empty($secret) && hash_equals($expected, $secret);
    }

    /**
     * Handshake Ping Endpoint to test bidirectional bridge
     */
    public function ping(Request $request): JsonResponse
    {
        if (!$this->verifySecret($request)) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Invalid Stayport partner secret',
            ], 401);
        }

        return response()->json([
            'success' => true,
            'message' => 'OgaDriver × Stayport.ng Bridge Online & Connected',
            'version' => '2.0.0',
            'partner' => 'Stayport.ng / mystayport',
            'capabilities' => [
                'airport_pickups' => true,
                'hotel_transfers' => true,
                'chauffeur_hire' => true,
                'realtime_tracking' => true,
                'webhooks' => true,
            ],
            'timestamp' => now()->toIso8601String(),
        ]);
    }

    /**
     * Receive and dispatch a guest ride/pickup job from Stayport.ng
     */
    public function dispatch(Request $request): JsonResponse
    {
        if (!$this->verifySecret($request)) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized: Invalid Stayport partner secret',
            ], 401);
        }

        // Normalize parameter aliases for flexible integration
        $bookingRef = $request->input('bookingRef', $request->input('booking_ref', $request->input('reservationId', $request->input('ref'))));
        $passengerName = $request->input('passengerName', $request->input('passenger_name', $request->input('guestName', $request->input('name'))));
        $passengerPhone = $request->input('passengerPhone', $request->input('passenger_phone', $request->input('guestPhone', $request->input('phone'))));
        $passengerEmail = $request->input('passengerEmail', $request->input('passenger_email', $request->input('guestEmail', $request->input('email'))));
        $pickupLocation = $request->input('pickupLocation', $request->input('pickup_location', $request->input('pickup', 'Airport Terminal')));
        $dropoffLocation = $request->input('dropoffLocation', $request->input('dropoff_location', $request->input('dropoff', 'Stayport Partner Hotel')));
        $offeredPrice = (float) $request->input('offeredPriceNgn', $request->input('offered_price_ngn', $request->input('amount', $request->input('fare', 25000))));
        $pickupLat = (float) $request->input('pickupLat', $request->input('pickup_lat', $request->input('pickup_latitude', 6.5774)));
        $pickupLng = (float) $request->input('pickupLng', $request->input('pickup_lng', $request->input('pickup_longitude', 3.3212)));
        $dropoffLat = (float) $request->input('dropoffLat', $request->input('dropoff_lat', $request->input('dropoff_latitude', 6.4281)));
        $dropoffLng = (float) $request->input('dropoffLng', $request->input('dropoff_lng', $request->input('dropoff_longitude', 3.4219)));
        $flightNumber = $request->input('flightNumber', $request->input('flight_number'));
        $hotelName = $request->input('hotelName', $request->input('hotel_name', $dropoffLocation));

        if (empty($bookingRef)) {
            return response()->json(['success' => false, 'message' => 'bookingRef or booking_ref is required'], 422);
        }
        if (empty($passengerName)) {
            return response()->json(['success' => false, 'message' => 'passengerName or guestName is required'], 422);
        }
        if (empty($passengerPhone)) {
            return response()->json(['success' => false, 'message' => 'passengerPhone or guestPhone is required'], 422);
        }

        // 1. Locate or create official Stayport Partner Hirer profile
        $hirer = Hirer::where('company_name', 'like', '%Stayport%')->first();
        if (!$hirer) {
            $user = User::where('email', 'dispatch@stayport.ng')->first();
            if (!$user) {
                $user = User::firstOrCreate(
                    ['email' => 'dispatch@stayport.ng'],
                    [
                        'name' => 'Stayport.ng Official Dispatch',
                        'phone' => '+2348000782976',
                        'password' => bcrypt('stayport_dispatch_' . time()),
                        'role_id' => 2, // Hirer
                        'email_verified_at' => now(),
                    ]
                );
            }

            $hirer = Hirer::create([
                'user_id' => $user->id,
                'company_name' => 'Stayport.ng Official Airport & Hotel Dispatch',
                'subscription_tier' => 'enterprise',
                'max_concurrent_contracts' => 999,
                'verification_status' => 'verified',
            ]);
        }

        $dispatchRef = $request->input('dispatchRef', $request->input('dispatch_ref', 'DSP-' . strtoupper(substr(uniqid(), -6))));
        
        $pickupTime = $request->input('pickupTimeIso', $request->input('pickup_time'))
            ? Carbon::parse($request->input('pickupTimeIso', $request->input('pickup_time')))->toDateTimeString()
            : now()->addHours(1)->toDateTimeString();

        $vehicleType = strtolower($request->input('vehicleType', $request->input('vehicle_type', 'executive')));

        $standards = [
            '❄️ AC Mandatory',
            '🧳 Luggage Assistance',
            '🏨 Stayport Official (' . $bookingRef . ')',
        ];
        if ($flightNumber) {
            $standards[] = '✈️ Flight ' . $flightNumber;
        }

        $serviceMode = $request->input('serviceType', $request->input('service_type', 'open_ride')); // 'open_ride' or 'chauffeur_hire'

        // Create the booking in OgaDriver
        $booking = Booking::create([
            'hirer_id' => $hirer->id,
            'driver_id' => null,
            'title' => '🏨 Stayport Official: ' . $pickupLocation . ' → ' . $dropoffLocation,
            'description' => 'Official Stayport.ng Hotel Reservation Pickup (' . $bookingRef . ')',
            'route_description' => $pickupLocation . ' → ' . $dropoffLocation,
            'vehicle_type' => $vehicleType,
            'pickup_location' => $pickupLocation,
            'pickup_latitude' => $pickupLat,
            'pickup_longitude' => $pickupLng,
            'dropoff_location' => $dropoffLocation,
            'dropoff_latitude' => $dropoffLat,
            'dropoff_longitude' => $dropoffLng,
            'pickup_time' => $pickupTime,
            'distance_km' => (float) $request->input('distanceKm', $request->input('distance_km', 18.5)),
            'agreed_rate' => $offeredPrice,
            'offer_price' => $offeredPrice,
            'pricing_type' => 'trip',
            'booking_mode' => $serviceMode === 'chauffeur_hire' ? 'direct_hire' : 'open_ride',
            'contract_type' => 'daily',
            'status' => 'pending',
            'special_requirements' => $standards,
            'metadata' => [
                'partner' => 'Stayport.ng',
                'partner_name' => 'Stayport.ng Directories',
                'stayport_booking_ref' => $bookingRef,
                'stayport_dispatch_ref' => $dispatchRef,
                'flight_number' => $flightNumber,
                'hotel_name' => $hotelName,
                'open_bid' => true,
                'is_scheduled' => true,
                'scheduled_at' => $pickupTime,
                'passenger' => [
                    'name' => $passengerName,
                    'phone' => $passengerPhone,
                    'email' => $passengerEmail,
                ],
            ],
        ]);

        try {
            broadcast(new BookingStatusUpdated($booking->fresh(['hirer.user']), 'created'));
        } catch (\Throwable $e) {}

        Log::channel('single')->info("Stayport job dispatched into OgaDriver radar: #{$booking->id} (Ref: {$bookingRef})");

        return response()->json([
            'success' => true,
            'message' => 'Stayport pickup job dispatched to OgaDriver radar successfully',
            'data' => [
                'ogadriver_booking_id' => $booking->id,
                'stayport_booking_ref' => $bookingRef,
                'stayport_dispatch_ref' => $dispatchRef,
                'status' => 'pending',
                'tracking_url' => url("/bookings/{$booking->id}/track"),
                'created_at' => $booking->created_at->toIso8601String(),
            ],
        ], 201);
    }

    /**
     * Get live status of a Stayport dispatched booking
     */
    public function status(Request $request, string $bookingRef): JsonResponse
    {
        if (!$this->verifySecret($request)) {
            return response()->json(['success' => false, 'message' => 'Unauthorized'], 401);
        }

        $booking = Booking::with(['driver.user', 'driver.vehicle', 'hirer.user'])
            ->where(function ($q) use ($bookingRef) {
                $q->whereJsonContains('metadata->stayport_booking_ref', $bookingRef)
                  ->orWhereJsonContains('metadata->stayport_dispatch_ref', $bookingRef)
                  ->orWhere('id', $bookingRef);
            })
            ->first();

        if (!$booking) {
            return response()->json([
                'success' => false,
                'message' => "Booking reference '{$bookingRef}' not found",
            ], 404);
        }

        $driver = $booking->driver;
        $driverUser = $driver?->user;
        $vehicle = $driver?->vehicle;

        return response()->json([
            'success' => true,
            'data' => [
                'ogadriver_booking_id' => $booking->id,
                'stayport_booking_ref' => $booking->metadata['stayport_booking_ref'] ?? $bookingRef,
                'status' => $booking->status,
                'pickup_location' => $booking->pickup_location,
                'dropoff_location' => $booking->dropoff_location,
                'agreed_rate' => (float) ($booking->agreed_rate ?? $booking->offer_price ?? 0),
                'assigned_driver' => $driver ? [
                    'id' => $driver->id,
                    'name' => $driverUser?->name ?? 'Verified Partner',
                    'phone' => $driverUser?->phone ?? '',
                    'avatar' => $driverUser?->avatar ?? null,
                    'rating' => (float) ($driver->rating ?? 5.0),
                    'vehicle' => $vehicle ? [
                        'make' => $vehicle->make,
                        'model' => $vehicle->model,
                        'year' => $vehicle->year,
                        'color' => $vehicle->color,
                        'plate_number' => $vehicle->plate_number,
                        'photo' => $vehicle->front_photo_url ?? $vehicle->front_photo,
                    ] : null,
                ] : null,
            ],
        ]);
    }

    /**
     * Cancel Stayport booking
     */
    public function cancel(Request $request): JsonResponse
    {
        if (!$this->verifySecret($request)) {
            return response()->json(['success' => false, 'message' => 'Unauthorized'], 401);
        }

        $bookingRef = $request->input('bookingRef') ?: $request->input('booking_ref') ?: $request->input('ogadriver_booking_id');
        if (!$bookingRef) {
            return response()->json(['success' => false, 'message' => 'bookingRef required'], 400);
        }

        $booking = Booking::with('driver')
            ->where(function ($q) use ($bookingRef) {
                $q->whereJsonContains('metadata->stayport_booking_ref', $bookingRef)
                  ->orWhereJsonContains('metadata->stayport_dispatch_ref', $bookingRef)
                  ->orWhere('id', $bookingRef);
            })
            ->first();

        if (!$booking) {
            return response()->json(['success' => false, 'message' => 'Booking not found'], 404);
        }

        if (in_array($booking->status, ['completed', 'cancelled'], true)) {
            return response()->json(['success' => false, 'message' => "Booking already {$booking->status}"], 400);
        }

        $booking->update([
            'status' => 'cancelled',
            'cancelled_at' => now(),
            'cancellation_reason' => $request->input('reason', 'Stayport guest cancelled'),
        ]);

        if ($booking->driver) {
            $booking->driver->update(['is_available' => true, 'job_status' => 'available']);
        }

        try {
            broadcast(new BookingStatusUpdated($booking, 'cancelled'));
        } catch (\Throwable $e) {}

        return response()->json([
            'success' => true,
            'message' => 'Stayport booking cancelled successfully',
            'data' => $booking,
        ]);
    }
}
