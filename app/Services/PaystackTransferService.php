<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class PaystackTransferService
{
    protected $secretKey;
    protected $baseUrl = 'https://api.paystack.co';

    public function __construct()
    {
        $this->secretKey = env('PAYSTACK_SECRET_KEY');
    }

    /**
     * Get list of banks from Paystack for given country
     */
    public function getBanks($country = 'nigeria')
    {
        try {
            $response = Http::withToken($this->secretKey)
                ->get($this->baseUrl . '/bank', ['country' => strtolower($country)]);

            if ($response->successful()) {
                return $response->json()['data'] ?? [];
            }
            return [];
        } catch (\Exception $e) {
            Log::error('Paystack Get Banks Failed', ['error' => $e->getMessage()]);
            return [];
        }
    }

    public function resolveAccount($accountNumber, $bankCode)
    {
        try {
            if (empty($this->secretKey)) {
                Log::warning('Paystack secret key is unconfigured; bank account resolution unavailable.');
                return null;
            }

            $response = Http::withToken($this->secretKey)
                ->timeout(12)
                ->get($this->baseUrl . '/bank/resolve', [
                    'account_number' => $accountNumber,
                    'bank_code' => $bankCode
                ]);

            if ($response->successful()) {
                return $response->json()['data'] ?? null;
            }

            Log::warning('Paystack Resolve Account Unsuccessful', ['response' => $response->json()]);
            return null;
        } catch (\Exception $e) {
            Log::error('Paystack Resolve Account Exception', ['error' => $e->getMessage()]);
            return null;
        }
    }

    /**
     * Create a transfer recipient on Paystack
     * 
     * @param string $name
     * @param string $accountNumber
     * @param string $bankCode
     * @return string|null Recipient Code or null on failure
     */
    public function createRecipient($name, $accountNumber, $bankCode)
    {
        try {
            $response = Http::withToken($this->secretKey)
                ->post($this->baseUrl . '/transferrecipient', [
                    'type' => 'nuban',
                    'name' => $name,
                    'account_number' => $accountNumber,
                    'bank_code' => $bankCode,
                    'currency' => 'NGN'
                ]);

            $result = $response->json();

            if ($response->successful() && isset($result['data']['recipient_code'])) {
                return $result['data']['recipient_code'];
            }

            Log::error('Paystack Create Recipient Failed', ['response' => $result]);
            return null;
        } catch (\Exception $e) {
            Log::error('Paystack Create Recipient Exception', ['error' => $e->getMessage()]);
            return null;
        }
    }

    /**
     * Initiate the actual fund transfer
     * 
     * @param float $amount Amount in Naira
     * @param string $recipientCode
     * @param string $reference
     * @param string $reason
     * @return array
     */
    public function initiateTransfer($amount, $recipientCode, $reference, $reason = 'OgaDriver Withdrawal')
    {
        try {
            // Paystack expects amount in Kobo
            $amountInKobo = (int) round($amount * 100);

            $response = Http::withToken($this->secretKey)
                ->post($this->baseUrl . '/transfer', [
                    'source' => 'balance',
                    'amount' => $amountInKobo,
                    'reference' => $reference,
                    'recipient' => $recipientCode,
                    'reason' => $reason
                ]);

            $result = $response->json();

            if ($response->successful() && $result['status'] === true) {
                return [
                    'success' => true,
                    'status' => $result['data']['status'] ?? 'processing',
                    'transfer_code' => $result['data']['transfer_code'] ?? null,
                    'message' => $result['message']
                ];
            }

            return [
                'success' => false,
                'message' => $result['message'] ?? 'Transfer initiation failed'
            ];
        } catch (\Exception $e) {
            Log::error('Paystack Initiate Transfer Exception', ['error' => $e->getMessage()]);
            return [
                'success' => false,
                'uncertain' => true,
                'message' => 'Connection timeout or interrupted response; provider outcome is uncertain',
            ];
        }
    }

    /**
     * Find or create a Paystack customer for the given user.
     *
     * @return string|null customer_code e.g. "CUS_xxxxx"
     */
    public function ensureCustomer($user)
    {
        try {
            if (empty($this->secretKey) || empty($user->email)) {
                return null;
            }

            $existing = Http::withToken($this->secretKey)
                ->timeout(12)
                ->get($this->baseUrl . '/customer', ['email' => $user->email]);

            if ($existing->successful()) {
                $found = $existing->json()['data'][0]['customer_code'] ?? null;
                if ($found) {
                    return $found;
                }
            }

            $nameParts = preg_split('/\s+/', trim($user->name ?? ''), 2);
            $create = Http::withToken($this->secretKey)
                ->timeout(12)
                ->post($this->baseUrl . '/customer', [
                    'email' => $user->email,
                    'first_name' => $nameParts[0] ?? 'OgaDriver',
                    'last_name' => $nameParts[1] ?? 'User',
                    'phone' => $user->phone,
                ]);

            if ($create->successful()) {
                return $create->json()['data']['customer_code'] ?? null;
            }

            Log::warning('Paystack Customer Create Failed', ['response' => $create->json()]);
            return null;
        } catch (\Exception $e) {
            Log::error('Paystack Ensure Customer Exception', ['error' => $e->getMessage()]);
            return null;
        }
    }

    /**
     * Assign a Dedicated Virtual Account (NGN) to a Paystack customer so the
     * user gets a personal account number for wallet top-ups.
     *
     * @return array|null {account_number, bank_name, account_name}
     */
    public function assignDedicatedAccount($customerCode)
    {
        try {
            if (empty($this->secretKey) || empty($customerCode)) {
                return null;
            }

            $response = Http::withToken($this->secretKey)
                ->timeout(20)
                ->post($this->baseUrl . '/dedicated_account', [
                    'customer' => $customerCode,
                    'preferred_bank' => 'wema-bank',
                ]);

            if ($response->successful()) {
                $data = $response->json()['data'] ?? null;
                if ($data && !empty($data['account_number'])) {
                    return [
                        'account_number' => $data['account_number'],
                        'bank_name' => $data['bank']['name'] ?? 'Wema Bank',
                        'account_name' => $data['account_name'] ?? '',
                    ];
                }
            }

            Log::warning('Paystack DVA Assignment Unsuccessful', ['response' => $response->json()]);
            return null;
        } catch (\Exception $e) {
            Log::error('Paystack DVA Assignment Exception', ['error' => $e->getMessage()]);
            return null;
        }
    }
}
