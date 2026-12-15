<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Validator;

class BankController extends Controller
{
    /**
     * Verify a bank account using Paystack's bank resolve endpoint.
     * POST /api/bank/verify
     */
    public function verify(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'account_number' => 'required|digits:10',
            'bank_code'      => 'required|string',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $paystackSecret = env('PAYSTACK_SECRET_KEY');

        $response = Http::withHeaders([
            'Authorization' => "Bearer {$paystackSecret}",
            'Content-Type'  => 'application/json',
        ])->get('https://api.paystack.co/bank/resolve', [
            'account_number' => $request->account_number,
            'bank_code'      => $request->bank_code,
        ]);

        if ($response->failed()) {
            return response()->json([
                'error'   => 'Verification failed',
                'details' => $response->json(),
            ], $response->status());
        }

        return response()->json([
            'status'       => 'success',
            'account_name' => $response->json('account_name'),
            'bank_name'    => $response->json('bank_name'),
        ]);
    }
}
