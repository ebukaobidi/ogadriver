<?php

namespace App\Services;

use App\Models\Booking;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class StayportBridgeService
{
    /**
     * Notify Stayport (stayport.ng / mystayport) of ride lifecycle updates
     */
    public static function notifyStayport(Booking $booking, string $event): bool
    {
        $metadata = is_array($booking->metadata) ? $booking->metadata : (json_decode($booking->metadata, true) ?? []);
        
        $isStayport = ($metadata['partner'] ?? '') === 'Stayport.ng'
            || !empty($metadata['stayport_booking_ref'])
            || !empty($metadata['stayport_dispatch_ref']);

        if (!$isStayport) {
            return false;
        }

        $webhookUrl = config('services.stayport.webhook_url', env('STAYPORT_WEBHOOK_URL', 'https://stayport.ng/api/ogadriver/webhook'));
        $secret = (string) (config('services.stayport.partner_secret') ?: env('OGADRIVER_PARTNER_SECRET', ''));

        if (!$webhookUrl || empty($secret)) {
            Log::warning('Stayport bridge webhook skipped: missing webhook URL or STAYPORT_PARTNER_SECRET.');
            return false;
        }

        $booking->loadMissing(['driver.user', 'driver.vehicle', 'hirer.user']);
        $driver = $booking->driver;
        $driverUser = $driver?->user;
        $vehicle = $driver?->vehicle;

        $payload = [
            'event' => $event, // 'booking.accepted', 'booking.arrived', 'trip.started', 'trip.completed', 'booking.cancelled'
            'stayport_booking_ref' => $metadata['stayport_booking_ref'] ?? null,
            'stayport_dispatch_ref' => $metadata['stayport_dispatch_ref'] ?? null,
            'ogadriver_booking_id' => $booking->id,
            'status' => $booking->status,
            'pickup_location' => $booking->pickup_location,
            'dropoff_location' => $booking->dropoff_location,
            'agreed_rate' => (float) ($booking->agreed_rate ?? $booking->offer_price ?? 0),
            'currency' => 'NGN',
            'updated_at' => now()->toIso8601String(),
            'driver' => $driver ? [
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
        ];

        try {
            $response = Http::timeout(6)
                ->withHeaders([
                    'X-OgaDriver-Partner-Secret' => $secret,
                    'X-Stayport-Partner-Secret' => $secret,
                    'Content-Type' => 'application/json',
                    'User-Agent' => 'OgaDriver-Stayport-Bridge/2.0',
                ])
                ->post($webhookUrl, $payload);

            Log::channel('single')->info("Stayport webhook dispatched [{$event}] for booking #{$booking->id}", [
                'stayport_ref' => $metadata['stayport_booking_ref'] ?? null,
                'status' => $response->status(),
            ]);

            return $response->successful();
        } catch (\Throwable $e) {
            Log::warning("Stayport webhook dispatch failed: " . $e->getMessage());
            return false;
        }
    }
}
