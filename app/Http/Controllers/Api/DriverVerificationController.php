<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Ai\Agents\DocumentVerificationAgent;
use App\Services\NINVerificationService;
use App\Services\PaystackTransferService;
use App\Models\Driver;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class DriverVerificationController extends Controller
{
    /**
     * AI-Powered Driver License OCR Verification
     */
    public function verifyLicense(Request $request)
    {
        $request->validate([
            'document' => 'required|image|mimes:jpeg,png,jpg|max:5120',
        ]);

        $path = $request->file('document')->store('temp-documents', 'local');
        $fullPath = Storage::disk('local')->path($path);

        try {
            // Execute the AI agent with the uploaded image attachment
            $agent = new DocumentVerificationAgent();
            $result = $agent->prompt(
                'Extract all verification details from this driver document image.',
                attachments: [$fullPath]
            );

            return response()->json([
                'status' => 'success',
                'data' => $result->array(),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'status' => 'error',
                'message' => 'OCR extraction failed: ' . $e->getMessage()
            ], 500);
        } finally {
            // Clean up temporary storage file
            Storage::disk('local')->delete($path);
        }
    }

    /**
     * National Identification Number (NIN / NIMC) Verification API
     * Connects with national identity registry / Prembly / VerifyMe
     */
    public function verifyNIN(Request $request, NINVerificationService $ninService)
    {
        $request->validate([
            'nin' => 'required|string|min:11|max:11',
            'firstname' => 'nullable|string|max:100',
            'lastname' => 'nullable|string|max:100',
            'dob' => 'nullable|string',
            'phone' => 'nullable|string',
        ]);

        $user = auth('sanctum')->user() ?? auth()->user();
        $firstName = $request->firstname;
        $lastName = $request->lastname;

        if (!$firstName && $user) {
            $parts = explode(' ', $user->name, 2);
            $firstName = $parts[0] ?? '';
            $lastName = $parts[1] ?? '';
        }

        $result = $ninService->verifyNIN(
            $request->nin,
            $firstName,
            $lastName,
            $request->dob,
            $request->phone
        );

        if (!$result['success']) {
            return response()->json([
                'success' => false,
                'message' => $result['message'] ?? 'NIN Verification failed.',
            ], 422);
        }

        // If driver is authenticated, link NIN and flag as verified on Driver record safely
        if ($user) {
            try {
                $driver = Driver::where('user_id', $user->id)->first();
                if (!$driver && $user->isDriver()) {
                    $driver = Driver::create(['user_id' => $user->id]);
                }
                if ($driver) {
                    $verifiedNin = $result['data']['nin'] ?? $request->nin;
                    if (\Illuminate\Support\Facades\Schema::hasColumn('drivers', 'nin')) {
                        $driver->nin = $verifiedNin;
                    }
                    if (\Illuminate\Support\Facades\Schema::hasColumn('drivers', 'nin_number')) {
                        $driver->nin_number = $verifiedNin;
                    }
                    if (\Illuminate\Support\Facades\Schema::hasColumn('drivers', 'biometric_verified')) {
                        $driver->biometric_verified = true;
                    }
                    $driver->save();
                }
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning('NIN driver record update notice: ' . $e->getMessage());
            }
        }

        return response()->json([
            'success' => true,
            'message' => 'National Identification Number (NIN) verified successfully.',
            'data' => $result['data'],
        ]);
    }

    /**
     * Bank Account Number Verification API (NUBAN / NIBSS / Paystack)
     */
    public function verifyBankAccount(Request $request, PaystackTransferService $paystackService)
    {
        $request->validate([
            'account_number' => 'required|string|min:8|max:20',
            'bank_code' => 'required|string',
            'country' => 'nullable|string',
        ]);

        $country = strtolower($request->get('country', 'nigeria'));
        $resolved = null;

        if ($country === 'nigeria') {
            $resolved = $paystackService->resolveAccount($request->account_number, $request->bank_code);
        }

        if (!$resolved || empty($resolved['account_name'])) {
            return response()->json([
                'success' => false,
                'status' => 'provider_unavailable',
                'message' => 'Bank account verification provider is currently unavailable or account could not be resolved.',
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Bank account resolved and verified successfully.',
            'data' => [
                'account_number' => $request->account_number,
                'bank_code' => $request->bank_code,
                'account_name' => $resolved['account_name'],
                'verified' => true,
                'verified_at' => now()->toIso8601String(),
            ]
        ]);
    }
}
