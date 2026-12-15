<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;

class PaystackService
{
    protected $secretKey;

    public function __construct()
    {
        $this->secretKey = env('PAYSTACK_SECRET_KEY');
    }

    /**
     * Initialise a Paystack payment.
     * @param array $payload ['email'=>..., 'amount'=>..., 'reference'=>...]
     */
    public function initializePayment(array $payload)
    {
        return Http::withHeaders([
            'Authorization' => "Bearer {$this->secretKey}",
            'Content-Type' => 'application/json',
        ])->post('https://api.paystack.co/transaction/initialize', $payload);
    }

    /**
     * Verify a Paystack transaction.
     * @param string $reference
     */
    public function verifyPayment(string $reference)
    {
        return Http::withHeaders([
            'Authorization' => "Bearer {$this->secretKey}",
        ])->get("https://api.paystack.co/transaction/verify/{$reference}");
    }

    /**
     * Transfer funds to a bank account (driver payout).
     * @param array $payload ['reference'=>..., 'amount'=>..., 'recipient'=>[...]]
     */
    public function transfer(array $payload)
    {
        return Http::withHeaders([
            'Authorization' => "Bearer {$this->secretKey}",
            'Content-Type' => 'application/json',
        ])->post('https://api.paystack.co/transfer', $payload);
    }
}
