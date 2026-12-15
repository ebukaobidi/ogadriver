<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('refund_authorizations')) {
            Schema::create('refund_authorizations', function (Blueprint $table) {
                $table->id();
                $table->foreignId('original_transaction_id')->constrained('transactions')->restrictOnDelete();
                $table->foreignId('actor_id')->constrained('users')->restrictOnDelete();
                $table->foreignId('beneficiary_wallet_id')->constrained('wallets')->restrictOnDelete();
                $table->string('event_type', 64);
                $table->string('event_reference', 128);
                $table->string('policy', 64);
                $table->unsignedBigInteger('approved_amount_kobo');
                $table->unsignedBigInteger('refunded_amount_kobo')->default(0);
                $table->string('status', 32)->default('approved');
                $table->timestamp('revoked_at')->nullable();
                $table->timestamps();
                $table->unique(['event_reference', 'original_transaction_id'], 'refund_event_original_unique');
            });
        }

        if (Schema::hasTable('transactions')) {
            Schema::table('transactions', function (Blueprint $table) {
                if (!Schema::hasColumn('transactions', 'original_transaction_id')) {
                    $table->unsignedBigInteger('original_transaction_id')->nullable()->index();
                }
                if (!Schema::hasColumn('transactions', 'refund_authorization_id')) {
                    $table->unsignedBigInteger('refund_authorization_id')->nullable()->index();
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('transactions')) {
            Schema::table('transactions', function (Blueprint $table) {
                foreach (['original_transaction_id', 'refund_authorization_id'] as $column) {
                    if (Schema::hasColumn('transactions', $column)) {
                        $table->dropColumn($column);
                    }
                }
            });
        }
        Schema::dropIfExists('refund_authorizations');
    }
};
