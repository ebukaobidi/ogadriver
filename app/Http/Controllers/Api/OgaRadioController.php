<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\RadioMessage;
use App\Models\Driver;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class OgaRadioController extends Controller
{
    /**
     * Regional Walkie-Talkie Tactical Comms Channels
     */
    protected array $baseChannels = [
        'lagos_mainland' => [
            'id' => 'lagos_mainland',
            'channel_code' => 'CH-01',
            'frequency' => 'CH-01 (146.520 MHz)',
            'name' => 'Lagos Mainland Grid',
            'coverage' => 'Ikeja, Yaba, Surulere, 3rd Mainland Bridge',
            'center' => ['latitude' => 6.5950, 'longitude' => 3.3450],
        ],
        'lagos_island' => [
            'id' => 'lagos_island',
            'channel_code' => 'CH-02',
            'frequency' => 'CH-02 (147.120 MHz)',
            'name' => 'Island & Lekki Corridor',
            'coverage' => 'VI, Ikoyi, Lekki Phase 1, Ajah, Epe',
            'center' => ['latitude' => 6.4311, 'longitude' => 3.4285],
        ],
        'abuja_fct' => [
            'id' => 'abuja_fct',
            'channel_code' => 'CH-03',
            'frequency' => 'CH-03 (146.880 MHz)',
            'name' => 'Abuja Federal Net',
            'coverage' => 'Central Area, Maitama, Wuse, Airport Road',
            'center' => ['latitude' => 9.0765, 'longitude' => 7.4753],
        ],
        'port_harcourt' => [
            'id' => 'port_harcourt',
            'channel_code' => 'CH-04',
            'frequency' => 'CH-04 (147.240 MHz)',
            'name' => 'Port Harcourt Hub',
            'coverage' => 'GRA, Trans-Amadi, Aba Road, Airport',
            'center' => ['latitude' => 4.8156, 'longitude' => 7.0498],
        ],
        'sos_emergency' => [
            'id' => 'sos_emergency',
            'channel_code' => 'CH-09',
            'frequency' => 'CH-09 (SOS Emergency)',
            'name' => '🚨 SOS Road Emergency Net',
            'coverage' => 'Nationwide Priority Hazard, Breakdown & Security Net',
            'center' => null,
        ],
    ];

    /**
     * List all radio channels with dynamic proximity and real listener counts
     */
    public function getChannels(Request $request): JsonResponse
    {
        $driverLat = $request->float('lat');
        $driverLng = $request->float('lng');

        $channels = [];

        // Dynamic Proximity Channel if coordinates are supplied.
        // Grid-based (~0.18° ≈ 20 km cells) so only drivers physically near each
        // other share the net — a single shared "local" id would let a Lagos
        // driver hear an Abuja net.
        if ($driverLat && $driverLng) {
            $zone = $this->zoneChannelFor($driverLat, $driverLng);
            $proxFloor = Cache::get('oga_radio_floor_' . $zone['id']);
            $proxListeners = $this->getListenerCount($zone['id']);
            $channels[] = array_merge($zone, [
                'distance_km' => 0.0,
                'active_listeners' => $proxListeners,
                'active_drivers_on_net' => $proxListeners,
                'is_busy' => (bool)$proxFloor,
                'speaker_name' => $proxFloor['speaker']['name'] ?? null,
            ]);
        }

        foreach ($this->baseChannels as $id => $info) {
            $floor = Cache::get('oga_radio_floor_' . $id);
            $listenerCount = $this->getListenerCount($id);

            // Compute distance if driver coordinates are provided
            $distKm = null;
            if ($driverLat && $driverLng && !empty($info['center'])) {
                $distKm = round($this->haversineDistance(
                    $driverLat,
                    $driverLng,
                    $info['center']['latitude'],
                    $info['center']['longitude']
                ), 1);
            }

            $channels[] = array_merge($info, [
                'distance_km' => $distKm,
                'active_listeners' => $listenerCount,
                'active_drivers_on_net' => $listenerCount,
                'is_busy' => (bool)$floor,
                'speaker_name' => $floor['speaker']['name'] ?? null,
            ]);
        }

        return response()->json([
            'success' => true,
            'data' => $channels,
        ]);
    }

    /**
     * Get real-time status and recent real voice messages of a channel
     */
    public function getStatus(Request $request): JsonResponse
    {
        $channelId = $request->input('channel', 'lagos_mainland');
        $floorKey = 'oga_radio_floor_' . $channelId;
        $currentFloor = Cache::get($floorKey);

        $activeSpeaker = null;
        $floorStatus = 'idle';

        if ($currentFloor) {
            $startedAt = $currentFloor['speaker']['started_at'] ?? now()->timestamp;
            $elapsed = max(0, now()->timestamp - $startedAt);

            if ($elapsed >= 15) {
                Cache::forget($floorKey);
            } else {
                $floorStatus = 'transmitting';
                $activeSpeaker = array_merge($currentFloor['speaker'], [
                    'seconds_elapsed' => $elapsed,
                    'remaining_seconds' => max(0, 15 - $elapsed),
                ]);
            }
        }

        // Fetch real voice messages from database
        $messages = RadioMessage::where('channel_id', $channelId)
            ->orderBy('id', 'desc')
            ->take(20)
            ->get()
            ->map(function ($msg) {
                return [
                    'id' => $msg->id,
                    'driver' => $msg->driver_name,
                    'driver_vehicle' => $msg->driver_vehicle,
                    'location' => $msg->location_name ?: 'On Route',
                    'audio_url' => $msg->audio_url,
                    'duration' => $msg->duration_seconds,
                    'duration_text' => $msg->duration_seconds ? round($msg->duration_seconds, 1) . 's' : 'Voice Burst',
                    'message' => 'Voice burst transmission (' . round($msg->duration_seconds ?: 2.5, 1) . 's)',
                    'time_ago' => $msg->created_at->diffForHumans(null, true) . ' ago',
                    'timestamp' => $msg->created_at->toIso8601String(),
                ];
            });

        $channelInfo = $this->baseChannels[$channelId] ?? [
            'id' => $channelId,
            'channel_code' => 'CH-LOC',
            'frequency' => 'CH-LOC',
            'name' => 'Local Sector Tactical Net',
            'coverage' => 'Nearby Sector',
        ];

        return response()->json([
            'success' => true,
            'data' => [
                'channel' => array_merge($channelInfo, [
                    'active_listeners' => $this->getListenerCount($channelId),
                ]),
                'floor_status' => $floorStatus,
                'active_speaker' => $activeSpeaker,
                'recent_chatter' => $messages,
                'max_duration_seconds' => 15,
            ]
        ]);
    }

    /**
     * Request microphone floor token (Half-Duplex Token Arbitration)
     */
    public function requestFloor(Request $request): JsonResponse
    {
        $user = $request->user();
        $channelId = $request->input('channel', 'lagos_mainland');

        $floorKey = 'oga_radio_floor_' . $channelId;
        $currentFloor = Cache::get($floorKey);

        if ($currentFloor && $currentFloor['user_id'] != $user->id) {
            $startedAt = $currentFloor['speaker']['started_at'] ?? now()->timestamp;
            $elapsed = now()->timestamp - $startedAt;

            if ($elapsed < 15) {
                return response()->json([
                    'success' => false,
                    'error_code' => 'CHANNEL_BUSY',
                    'message' => 'Frequency Occupied: Driver ' . $currentFloor['speaker']['name'] . ' is transmitting. Floor is locked.',
                    'active_speaker' => $currentFloor['speaker'],
                    'remaining_seconds' => 15 - $elapsed,
                ], 409);
            }
        }

        $driver = $user->driver;
        $vehicle = $driver?->vehicle_make ? ($driver->vehicle_make . ($driver->vehicle_model ? ' ' . $driver->vehicle_model : '')) : 'Partner';

        $speakerData = [
            'user_id' => $user->id,
            'driver_id' => $driver?->id,
            'name' => $user->name ? explode(' ', $user->name)[0] : 'Driver ' . $user->id,
            'vehicle' => $vehicle,
            'location' => $driver?->current_location ?: ($request->input('location') ?: 'On Route (Active GPS)'),
            'started_at' => now()->timestamp,
        ];

        Cache::put($floorKey, [
            'user_id' => $user->id,
            'speaker' => $speakerData,
        ], now()->addSeconds(15));

        return response()->json([
            'success' => true,
            'floor_status' => 'transmitting',
            'max_duration_seconds' => 15,
            'message' => 'Floor granted. Microphone live on air.',
            'speaker' => $speakerData,
        ]);
    }

    /**
     * Transmit real recorded voice burst to channel
     */
    public function transmitVoiceBurst(Request $request): JsonResponse
    {
        $request->validate([
            'channel' => 'required|string',
            'audio' => 'required|file|max:15360', // 15MB max audio
            'duration' => 'nullable|numeric',
            'location_name' => 'nullable|string|max:191',
            'lat' => 'nullable|numeric',
            'lng' => 'nullable|numeric',
        ]);

        $user = $request->user();
        $channelId = $request->input('channel', 'lagos_mainland');
        $floorKey = 'oga_radio_floor_' . $channelId;

        // Release floor token
        Cache::forget($floorKey);

        $driver = $user->driver;
        $audioFile = $request->file('audio');

        // Store file in public disk storage
        $extension = $audioFile->getClientOriginalExtension() ?: 'm4a';
        $fileName = 'burst_' . time() . '_' . Str::random(8) . '.' . $extension;
        $storedPath = $audioFile->storeAs('radio_bursts', $fileName, 'public');

        $audioUrl = asset('storage/' . $storedPath);

        // Vehicle info
        $vehicle = $driver?->vehicle_make ? ($driver->vehicle_make . ($driver->vehicle_model ? ' ' . $driver->vehicle_model : '')) : 'Partner Vehicle';

        $radioMessage = RadioMessage::create([
            'channel_id' => $channelId,
            'user_id' => $user->id,
            'driver_id' => $driver?->id,
            'driver_name' => $user->name ? explode(' ', $user->name)[0] : 'Driver ' . $user->id,
            'driver_vehicle' => $vehicle,
            'location_name' => $request->input('location_name') ?: ($driver?->current_location ?: 'Active Sector'),
            'latitude' => $request->float('lat') ?: $driver?->current_latitude,
            'longitude' => $request->float('lng') ?: $driver?->current_longitude,
            'audio_url' => $audioUrl,
            'duration_seconds' => $request->float('duration') ?: 2.5,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Voice burst transmitted on air successfully.',
            'data' => [
                'id' => $radioMessage->id,
                'driver' => $radioMessage->driver_name,
                'location' => $radioMessage->location_name,
                'audio_url' => $radioMessage->audio_url,
                'duration' => $radioMessage->duration_seconds,
                'duration_text' => round($radioMessage->duration_seconds, 1) . 's',
                'time_ago' => 'Just now',
                'timestamp' => $radioMessage->created_at->toIso8601String(),
            ]
        ]);
    }

    /**
     * Release microphone floor token without audio
     */
    public function releaseFloor(Request $request): JsonResponse
    {
        $user = $request->user();
        $channelId = $request->input('channel', 'lagos_mainland');
        $floorKey = 'oga_radio_floor_' . $channelId;

        $currentFloor = Cache::get($floorKey);
        if ($currentFloor && $currentFloor['user_id'] == $user->id) {
            Cache::forget($floorKey);
        }

        return response()->json([
            'success' => true,
            'floor_status' => 'idle',
            'message' => 'Floor released. Channel is now idle and open.',
        ]);
    }

    /**
     * Fetch newly arrived voice bursts for real-time channel listening
     */
    public function getRecentMessages(Request $request): JsonResponse
    {
        $channelId = $request->input('channel', 'lagos_mainland');
        $sinceId = $request->integer('since_id', 0);

        $query = RadioMessage::where('channel_id', $channelId);
        if ($sinceId > 0) {
            $query->where('id', '>', $sinceId);
        }

        $messages = $query->orderBy('id', 'asc')
            ->take(15)
            ->get()
            ->map(function ($msg) {
                return [
                    'id' => $msg->id,
                    'driver' => $msg->driver_name,
                    'driver_vehicle' => $msg->driver_vehicle,
                    'location' => $msg->location_name ?: 'On Route',
                    'audio_url' => $msg->audio_url,
                    'duration' => $msg->duration_seconds,
                    'duration_text' => round($msg->duration_seconds, 1) . 's',
                    'time_ago' => $msg->created_at->diffForHumans(null, true) . ' ago',
                    'timestamp' => $msg->created_at->toIso8601String(),
                ];
            });

        return response()->json([
            'success' => true,
            'messages' => $messages,
        ]);
    }

    /**
     * Listener presence heartbeat
     */
    public function heartbeat(Request $request): JsonResponse
    {
        $user = $request->user();
        $channelId = $request->input('channel', 'lagos_mainland');

        if ($user) {
            $listenerKey = 'oga_radio_listeners_' . $channelId;
            $listeners = Cache::get($listenerKey, []);
            $listeners[$user->id] = now()->timestamp;

            // Purge expired listeners (inactive > 120s)
            $cutoff = now()->timestamp - 120;
            $listeners = array_filter($listeners, fn($ts) => $ts > $cutoff);

            Cache::put($listenerKey, $listeners, now()->addMinutes(3));
        }

        return response()->json([
            'success' => true,
            'active_listeners' => $this->getListenerCount($channelId),
        ]);
    }

    /**
     * Helper: Get current active listeners count for channel
     */
    protected function getListenerCount(string $channelId): int
    {
        $listeners = Cache::get('oga_radio_listeners_' . $channelId, []);
        $cutoff = now()->timestamp - 120;
        $activeCount = count(array_filter($listeners, fn($ts) => $ts > $cutoff));

        // Fallback: at least 1 listener (the querying user)
        return max($activeCount, 1);
    }

    /**
     * Haversine formula for distance between two points in KM
     */
    protected function haversineDistance(float $lat1, float $lon1, float $lat2, float $lon2): float
    {
        $earthRadius = 6371; // km
        $dLat = deg2rad($lat2 - $lat1);
        $dLon = deg2rad($lon2 - $lon1);
        $a = sin($dLat / 2) * sin($dLat / 2) +
            cos(deg2rad($lat1)) * cos(deg2rad($lat2)) *
            sin($dLon / 2) * sin($dLon / 2);
        $c = 2 * atan2(sqrt($a), sqrt(1 - $a));
        return $earthRadius * $c;
    }

    /**
     * Build a ~20km grid-zone proximity channel for a coordinate.
     * 0.18° grid ≈ 20 km cells — every driver inside the same cell shares one
     * "nearby drivers" net, and cells never mix cities.
     */
    protected function zoneChannelFor(float $lat, float $lng): array
    {
        $grid = 0.18;
        $latIndex = (int) floor($lat / $grid);
        $lngIndex = (int) floor($lng / $grid);

        return [
            'id' => 'prox_' . $latIndex . '_' . $lngIndex,
            'channel_code' => 'CH-LOC',
            'frequency' => 'CH-LOC (Local Tactical)',
            'name' => '📍 Nearby Drivers (~20 km)',
            'coverage' => 'Partners within ~20 km of your current location',
            'center' => [
                'latitude' => ($latIndex + 0.5) * $grid,
                'longitude' => ($lngIndex + 0.5) * $grid,
            ],
        ];
    }
}
