<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('users')) {
            Schema::table('users', function (Blueprint $table) {
                if (!Schema::hasColumn('users', 'virtual_account_number')) {
                    $table->string('virtual_account_number', 30)->nullable()->index();
                }
                if (!Schema::hasColumn('users', 'virtual_account_bank')) {
                    $table->string('virtual_account_bank', 120)->nullable();
                }
                if (!Schema::hasColumn('users', 'virtual_account_name')) {
                    $table->string('virtual_account_name', 150)->nullable();
                }
            });
        }
        if (!Schema::hasTable('payout_destinations')) {
            Schema::create('payout_destinations', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->string('bank_code', 30);
                $table->string('bank_name', 120);
                $table->string('account_number_last4', 4);
                $table->string('account_number_hash', 64)->index();
                $table->string('account_name_verified', 150);
                $table->string('verification_status', 32)->default('pending');
                $table->string('provider', 32)->default('paystack');
                $table->string('provider_verification_reference', 128)->nullable();
                $table->string('recipient_code', 128)->nullable();
                $table->timestamp('verified_at')->nullable();
                $table->boolean('is_authorized')->default(false);
                $table->timestamps();

                $table->unique(['user_id', 'account_number_hash']);
            });
        }

        if (Schema::hasTable('driver_payouts')) {
            Schema::table('driver_payouts', function (Blueprint $table) {
                if (!Schema::hasColumn('driver_payouts', 'payout_destination_id')) {
                    $table->unsignedBigInteger('payout_destination_id')->nullable()->after('user_id')->index();
                }
                if (!Schema::hasColumn('driver_payouts', 'provider_transfer_id')) {
                    $table->string('provider_transfer_id', 128)->nullable()->after('provider_reference')->index();
                }
                if (!Schema::hasColumn('driver_payouts', 'submission_status')) {
                    $table->string('submission_status', 32)->nullable()->after('status');
                }
                if (!Schema::hasColumn('driver_payouts', 'submission_claimed_at')) {
                    $table->timestamp('submission_claimed_at')->nullable();
                }
                if (!Schema::hasColumn('driver_payouts', 'submission_attempted_at')) {
                    $table->timestamp('submission_attempted_at')->nullable();
                }
                if (!Schema::hasColumn('driver_payouts', 'provider_acknowledged_at')) {
                    $table->timestamp('provider_acknowledged_at')->nullable();
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('users')) {
            Schema::table('users', function (Blueprint $table) {
                foreach (['virtual_account_number', 'virtual_account_bank', 'virtual_account_name'] as $column) {
                    if (Schema::hasColumn('users', $column)) {
                        $table->dropColumn($column);
                    }
                }
            });
        }
        if (Schema::hasTable('driver_payouts')) {
            Schema::table('driver_payouts', function (Blueprint $table) {
                foreach (['payout_destination_id', 'provider_transfer_id', 'submission_status', 'submission_claimed_at', 'submission_attempted_at', 'provider_acknowledged_at'] as $column) {
                    if (Schema::hasColumn('driver_payouts', $column)) {
                        $table->dropColumn($column);
                    }
                }
            });
        }
        Schema::dropIfExists('payout_destinations');
    }
};
