<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Subscription;
use Illuminate\Http\Request;

class AdminSubscriptionController extends Controller
{
    public function index(Request $request)
    {
        $role = $request->query('role', 'all'); // 'all' | 'employer' | 'operative'
        $category = $request->query('category'); // 'with_car' | 'without_car'

        $query = Subscription::with(['user.driver.vehicle', 'user.hirer', 'user.role'])
            ->orderBy('created_at', 'desc');

        if ($role === 'employer') {
            $query->where(function ($q) {
                $q->whereIn('type', [
                    'basic_recruiter',
                    'enterprise_elite',
                    'corporate',
                    'enterprise',
                    'Standard Gate',
                    'Elite Perimeter',
                    'Sovereign Fleet',
                ])->orWhereHas('user.hirer');
            });
        } elseif ($role === 'operative') {
            $query->where(function ($q) {
                $q->whereIn('type', [
                    '1-Day Shift Pass',
                    '7-Day Fleet Operative Pass',
                    '30-Day Executive Fleet Pass',
                    '90-Day Fleet Master Pass',
                    '1-Day Job Hunter Pass',
                    '7-Day Career Chauffeur Pass',
                    '30-Day Executive Chauffeur Pass',
                    '90-Day VIP Master Chauffeur',
                    'oga_basic',
                    'oga_premium',
                    'driver_pro',
                    'Trial Operative',
                    'Employment Seeker',
                    'Standard Operative',
                    'Elite Operative',
                    'Fleet Operative',
                ])->orWhereHas('user.driver');
            });

            if ($category === 'with_car') {
                $query->whereHas('user.driver', function ($q) {
                    $q->where('has_vehicle', true)
                      ->orWhereNotNull('vehicle_make')
                      ->orWhereHas('vehicle');
                });
            } elseif ($category === 'without_car') {
                $query->whereHas('user.driver', function ($q) {
                    $q->where(function ($sq) {
                        $sq->where('has_vehicle', false)
                           ->orWhereNull('has_vehicle');
                    })->whereNull('vehicle_make')
                      ->doesntHave('vehicle');
                });
            }
        }

        $subs = $query->get();

        $activeTiers = $subs->map(function ($sub) {
            $details = $sub->getTierDetails();
            $isEmployer = $sub->isEmployerSubscription() || (bool) $sub->user?->hirer;
            $driver = $sub->user?->driver;

            $driverCategory = null;
            $vehicleSummary = 'N/A';

            if (!$isEmployer && $driver) {
                $hasCar = (bool) ($driver->has_vehicle || $driver->vehicle_make || $driver->vehicle);
                $driverCategory = $hasCar ? 'with_car' : 'without_car';

                if ($hasCar) {
                    $make = $driver->vehicle_make ?: ($driver->vehicle?->make ?? 'Vehicle');
                    $model = $driver->vehicle_model ?: ($driver->vehicle?->model ?? '');
                    $plate = $driver->vehicle_plate_number ?: ($driver->vehicle?->plate_number ?? '');
                    $vehicleSummary = trim("{$make} {$model}" . ($plate ? " ({$plate})" : ''));
                } else {
                    $vehicleSummary = 'No Vehicle (Career Chauffeur)';
                }
            }

            $driverLimit = ($isEmployer && in_array($sub->type, ['enterprise_elite', 'Elite Perimeter', 'Sovereign Fleet', 'enterprise'], true))
                ? 'Unlimited'
                : ($isEmployer ? 5 : 'N/A');

            $status = 'Expired';
            if ($sub->isActive()) {
                $status = 'Active';
            }
            
            $driversHired = 0;
            if ($isEmployer && $sub->user && $sub->user->hirer) {
                $driversHired = \App\Models\TransportJob::where('hirer_id', $sub->user->hirer->id)
                    ->whereIn('status', ['assigned', 'in_progress', 'completed'])
                    ->distinct('driver_id')
                    ->count();
            }

            $daysRemaining = ($sub->ends_at && $sub->ends_at > now())
                ? max(1, (int) ceil(now()->diffInSeconds($sub->ends_at) / 86400))
                : 0;

            return [
                'id' => 'ACC-' . str_pad($sub->id, 4, '0', STR_PAD_LEFT),
                'sub_id' => $sub->id,
                'employer' => $sub->user ? $sub->user->name : 'Unknown',
                'member' => $sub->user ? $sub->user->name : 'Unknown',
                'email' => $sub->user?->email,
                'phone' => $sub->user?->phone,
                'role' => $isEmployer ? 'employer' : 'operative',
                'driver_category' => $driverCategory,
                'vehicle_summary' => $vehicleSummary,
                'tierName' => $sub->type ?: $details['name'],
                'amount' => (float) $sub->amount,
                'currency' => $sub->currency ?: 'NGN',
                'payment_method' => $sub->payment_method ?: 'wallet',
                'driverLimit' => $driverLimit,
                'driversHired' => $driversHired,
                'status' => $status,
                'validUntil' => $sub->ends_at ? $sub->ends_at->format('Y-m-d') : 'N/A',
                'daysRemaining' => $daysRemaining,
                'autoRenew' => (bool) $sub->auto_renew,
            ];
        });

        return response()->json([
            'status' => 'success',
            'data' => [
                'activeTiers' => $activeTiers,
            ]
        ]);
    }
}
