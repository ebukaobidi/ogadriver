<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('commercial_quotes')) {
            Schema::create('commercial_quotes', function (Blueprint $table) {
                $table->id();
                $table->string('quote_id', 64)->unique();
                $table->unsignedBigInteger('user_id')->index();
                $table->string('activity', 64);
                $table->string('opportunity_id', 64)->nullable();
                $table->string('currency', 8)->default('NGN');
                $table->bigInteger('nominal_fee_kobo')->default(0);
                $table->bigInteger('effective_charge_kobo')->default(0);
                $table->bigInteger('wallet_balance_kobo')->default(0);
                $table->bigInteger('min_deposit_kobo')->default(500000);
                $table->boolean('eligible')->default(false);
                $table->boolean('fee_enabled')->default(false);
                $table->boolean('already_active')->default(false);
                $table->string('policy_version', 32)->default('2026.06.2a');
                $table->timestamp('expires_at');
                $table->timestamp('consumed_at')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('financial_idempotency_keys')) {
            Schema::create('financial_idempotency_keys', function (Blueprint $table) {
                $table->id();
                $table->string('idempotency_key', 128)->unique();
                $table->unsignedBigInteger('user_id')->index();
                $table->string('action_type', 64);
                $table->string('opportunity_id', 64)->nullable();
                $table->string('request_fingerprint', 64);
                $table->string('status', 32)->default('completed');
                $table->string('transaction_reference', 128)->nullable();
                $table->json('response_payload')->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('financial_idempotency_keys');
        Schema::dropIfExists('commercial_quotes');
    }
};
