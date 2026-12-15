<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DriverPayout extends Model
{
    use HasFactory;

    protected $fillable = [
        'driver_id',
        'user_id',
        'amount',
        'bank_code',
        'bank_name',
        'account_number',
        'account_name',
        'transfer_reference',
        'status',
        'gateway',
        'failure_reason',
        'metadata',
        'provider_reference',
        'submitted_at',
        'settled_at',
        'payout_destination_id',
        'provider_transfer_id',
        'submission_status',
        'submission_claimed_at',
        'submission_attempted_at',
        'provider_acknowledged_at',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'metadata' => 'array',
            'submitted_at' => 'datetime',
            'settled_at' => 'datetime',
            'submission_claimed_at' => 'datetime',
            'submission_attempted_at' => 'datetime',
            'provider_acknowledged_at' => 'datetime',
        ];
    }

    public function driver()
    {
        return $this->belongsTo(Driver::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
