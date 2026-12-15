<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use App\Models\SubscriptionPlan;

class SubscriptionPlanSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $plans = [
            // Employer Plans
            [
                'target_role' => 'employer',
                'driver_category' => null,
                'name' => 'Standard Gate',
                'price' => '₦5,000',
                'period' => 'Pay-Per-Match',
                'limits' => '5 Standard Operatives Only',
                'status' => 'active',
                'isPopular' => false,
                'features' => [
                    'Access to Standard Operative Directory',
                    'Basic Identity Verification checks',
                    'Standard Matchmaking timeframe (48hrs)',
                    'Pay a flat fee per successful match'
                ]
            ],
            [
                'target_role' => 'employer',
                'driver_category' => null,
                'name' => 'Elite Perimeter',
                'price' => '₦25,000',
                'period' => 'Monthly',
                'limits' => 'Access to Elite Operatives',
                'status' => 'active',
                'isPopular' => true,
                'features' => [
                    'Priority matching with Elite Operatives (Ex-Military/Trained)',
                    'Full Digital Guarantor Dossier Access',
                    'Live GPS Telemetry tracking during transit',
                    '24/7 Priority Security Support',
                    'Instant Matchmaking (Under 2 hours)'
                ]
            ],
            [
                'target_role' => 'employer',
                'driver_category' => null,
                'name' => 'Sovereign Fleet',
                'price' => '₦250,000',
                'period' => 'Yearly',
                'limits' => 'Corporate Fleet Operations',
                'status' => 'active',
                'isPopular' => false,
                'features' => [
                    'Fleet-level SOS & Grid Monitoring',
                    'Custom Integration API for Corporate Systems',
                    'Dedicated Kidnap Prevention Liaison',
                    'Bulk Recruitment of Elite Operatives',
                    'Direct SLA Guarantees & Insurance Underwriting'
                ]
            ],

            // Operative Plans - Drivers With Car (Fleet Operative / Ride & Hire)
            [
                'target_role' => 'operative',
                'driver_category' => 'with_car',
                'name' => '1-Day Shift Pass',
                'price' => '₦300',
                'period' => 'Daily',
                'limits' => '1 Day Full Access',
                'status' => 'active',
                'isPopular' => false,
                'features' => [
                    'Full 24hr live on-demand street ride dispatch',
                    'Receive instant street rides & day hire requests',
                    '0% commission on your trip earnings',
                    'Standard FRSC road clearance'
                ]
            ],
            [
                'target_role' => 'operative',
                'driver_category' => 'with_car',
                'name' => '7-Day Fleet Operative Pass',
                'price' => '₦1,750',
                'period' => 'Weekly',
                'limits' => '7 Days Unlimited Access',
                'status' => 'active',
                'isPopular' => true,
                'features' => [
                    '7 consecutive days unmetered ride dispatch access',
                    'Airport queue & high-surge radar priority',
                    '0% commission on all rides & day hires',
                    'Oga Walkie-Talkie (PTT) voice channel access',
                    'Instant Fuel Loan qualification eligibility'
                ]
            ],
            [
                'target_role' => 'operative',
                'driver_category' => 'with_car',
                'name' => '30-Day Executive Fleet Pass',
                'price' => '₦6,000',
                'period' => 'Monthly',
                'limits' => '30 Days VIP Fleet Access',
                'status' => 'active',
                'isPopular' => false,
                'features' => [
                    '30 days seamless dispatch without daily renewals',
                    'VIP surge pricing access (+15% surge bonus)',
                    'Top algorithm ranking in client dispatch radar',
                    '0% platform commission guaranteed',
                    'Priority 24/7 road assistance & towing support'
                ]
            ],
            [
                'target_role' => 'operative',
                'driver_category' => 'with_car',
                'name' => '90-Day Fleet Master Pass',
                'price' => '₦13,500',
                'period' => 'Quarterly',
                'limits' => '90 Days Master Access',
                'status' => 'active',
                'isPopular' => false,
                'features' => [
                    '90 days continuous unmetered ride & hire dispatch',
                    'Free quarterly vehicle inspection voucher',
                    'Diamond Fleet verification badge',
                    'Priority Fuel credit line up to ₦100,000',
                    '24/7 dedicated fleet manager'
                ]
            ],

            // Operative Plans - Drivers Without Car (Career Chauffeur / Job Hunter)
            [
                'target_role' => 'operative',
                'driver_category' => 'without_car',
                'name' => '1-Day Job Hunter Pass',
                'price' => '₦300',
                'period' => 'Daily',
                'limits' => '1 Day Job Board Access',
                'status' => 'active',
                'isPopular' => false,
                'features' => [
                    'Full 24hr access to Corporate & Private Job Board',
                    'Direct phone contacts of verified Hirers looking for drivers',
                    '0% commission on your agreed monthly salary',
                    'FRSC background verification badge'
                ]
            ],
            [
                'target_role' => 'operative',
                'driver_category' => 'without_car',
                'name' => '7-Day Career Chauffeur Pass',
                'price' => '₦1,500',
                'period' => 'Weekly',
                'limits' => '7 Days Priority Access',
                'status' => 'active',
                'isPopular' => true,
                'features' => [
                    'Priority matching with VIP families & executives',
                    'Instant SMS & push alerts for high-salary vacancies',
                    '0% commission on all salary contracts',
                    'Guarantor verification assistance & guidance',
                    'Driver Simulator game certification badge'
                ]
            ],
            [
                'target_role' => 'operative',
                'driver_category' => 'without_car',
                'name' => '30-Day Executive Chauffeur Pass',
                'price' => '₦5,000',
                'period' => 'Monthly',
                'limits' => '30 Days Chauffeur Access',
                'status' => 'active',
                'isPopular' => false,
                'features' => [
                    'Guaranteed interview recommendations to top hirers (₦150k - ₦300k/mo)',
                    'Top-rank permanent listing in Hirer Directory',
                    '0% commission on monthly salary contracts',
                    'Diamond Chauffeur verification status',
                    'Priority 24/7 career dispute mediation'
                ]
            ],
            [
                'target_role' => 'operative',
                'driver_category' => 'without_car',
                'name' => '90-Day VIP Master Chauffeur',
                'price' => '₦12,000',
                'period' => 'Quarterly',
                'limits' => '90 Days VIP Placement Access',
                'status' => 'active',
                'isPopular' => false,
                'features' => [
                    'Direct corporate interview placement guarantee',
                    'Salary payment escrow protection guarantee',
                    'Guarantor form direct submission to employers',
                    'Zero commission on all multi-month contracts',
                    'Lifetime career accreditation record'
                ]
            ],
        ];

        // Disable foreign key constraints temporarily
        \Illuminate\Support\Facades\Schema::disableForeignKeyConstraints();
        
        SubscriptionPlan::truncate();

        foreach ($plans as $plan) {
            SubscriptionPlan::create($plan);
        }
        
        // Re-enable foreign key constraints
        \Illuminate\Support\Facades\Schema::enableForeignKeyConstraints();
    }
}
