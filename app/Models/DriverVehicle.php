<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DriverVehicle extends Model
{
    use HasFactory;

    protected $fillable = [
        'driver_id',
        'vehicle_type',
        'is_armored',
        'make',
        'model',
        'year',
        'color',
        'plate_number',
        'ownership_type',
        'expected_daily_rate',
        'expected_monthly_rate',
        'proof_of_ownership_doc',
        'vehicle_license_doc',
        'roadworthiness_doc',
        'commercial_insurance_doc',
        'insurance_expiry_date',
        'roadworthiness_expiry_date',
        'front_photo',
        'side_photo',
        'interior_photo',
        'verification_status',
        'is_active',
        'rejection_reason',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'is_armored' => 'boolean',
        'expected_daily_rate' => 'decimal:2',
        'expected_monthly_rate' => 'decimal:2',
        'insurance_expiry_date' => 'date',
        'roadworthiness_expiry_date' => 'date',
    ];

    protected $appends = [
        'front_photo_url',
        'side_photo_url',
        'interior_photo_url',
    ];

    public function getFrontPhotoUrlAttribute(): ?string
    {
        if (!$this->front_photo) return null;
        return str_starts_with($this->front_photo, 'http') ? $this->front_photo : asset('storage/' . $this->front_photo);
    }

    public function getSidePhotoUrlAttribute(): ?string
    {
        if (!$this->side_photo) return null;
        return str_starts_with($this->side_photo, 'http') ? $this->side_photo : asset('storage/' . $this->side_photo);
    }

    public function getInteriorPhotoUrlAttribute(): ?string
    {
        if (!$this->interior_photo) return null;
        return str_starts_with($this->interior_photo, 'http') ? $this->interior_photo : asset('storage/' . $this->interior_photo);
    }

    public function driver(): BelongsTo
    {
        return $this->belongsTo(Driver::class);
    }
}
