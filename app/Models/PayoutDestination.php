<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PayoutDestination extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'bank_code',
        'bank_name',
        'account_number_last4',
        'account_number_hash',
        'account_name_verified',
        'verification_status',
        'provider',
        'provider_verification_reference',
        'recipient_code',
        'verified_at',
        'is_authorized',
    ];

    protected function casts(): array
    {
        return [
            'verified_at' => 'datetime',
            'is_authorized' => 'boolean',
        ];
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function isVerifiedForPayout(): bool
    {
        return $this->verification_status === 'verified'
            && $this->is_authorized
            && $this->verified_at !== null;
    }
}
