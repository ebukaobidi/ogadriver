<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('subscriptions')) {
            $driver = Schema::getConnection()->getDriverName();
            if ($driver === 'mysql') {
                DB::statement("ALTER TABLE subscriptions MODIFY status VARCHAR(32) NOT NULL DEFAULT 'pending'");
            }

            Schema::table('subscriptions', function (Blueprint $table) {
                if (!Schema::hasColumn('subscriptions', 'subscription_plan_id')) {
                    $table->unsignedBigInteger('subscription_plan_id')->nullable()->after('user_id')->index();
                }
                if (!Schema::hasColumn('subscriptions', 'service_category')) {
                    $table->string('service_category', 32)->nullable()->after('type')->index();
                }
                if (!Schema::hasColumn('subscriptions', 'transaction_id')) {
                    $table->unsignedBigInteger('transaction_id')->nullable()->after('payment_reference')->index();
                }
                if (!Schema::hasColumn('subscriptions', 'payment_status')) {
                    $table->string('payment_status', 32)->nullable()->after('payment_method')->index();
                }
                if (!Schema::hasColumn('subscriptions', 'entitlement_source')) {
                    $table->string('entitlement_source', 32)->nullable()->after('payment_status');
                }
                if (!Schema::hasColumn('subscriptions', 'authorization_reference')) {
                    $table->string('authorization_reference', 128)->nullable()->after('entitlement_source');
                }
                if (!Schema::hasColumn('subscriptions', 'revoked_at')) {
                    $table->timestamp('revoked_at')->nullable()->after('ends_at');
                }
                if (!Schema::hasColumn('subscriptions', 'refunded_at')) {
                    $table->timestamp('refunded_at')->nullable()->after('revoked_at');
                }
            });
        }

        if (Schema::hasTable('commercial_quotes')) {
            Schema::table('commercial_quotes', function (Blueprint $table) {
                if (!Schema::hasColumn('commercial_quotes', 'plan_id')) {
                    $table->unsignedBigInteger('plan_id')->nullable()->after('opportunity_id')->index();
                }
                if (!Schema::hasColumn('commercial_quotes', 'service_category')) {
                    $table->string('service_category', 32)->nullable()->after('plan_id');
                }
                if (!Schema::hasColumn('commercial_quotes', 'entitlement_start')) {
                    $table->timestamp('entitlement_start')->nullable()->after('already_active');
                }
                if (!Schema::hasColumn('commercial_quotes', 'entitlement_expiry')) {
                    $table->timestamp('entitlement_expiry')->nullable()->after('entitlement_start');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('commercial_quotes')) {
            Schema::table('commercial_quotes', function (Blueprint $table) {
                foreach (['entitlement_expiry', 'entitlement_start', 'service_category', 'plan_id'] as $col) {
                    if (Schema::hasColumn('commercial_quotes', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        if (Schema::hasTable('subscriptions')) {
            Schema::table('subscriptions', function (Blueprint $table) {
                foreach ([
                    'refunded_at',
                    'revoked_at',
                    'authorization_reference',
                    'entitlement_source',
                    'payment_status',
                    'transaction_id',
                    'service_category',
                    'subscription_plan_id',
                ] as $col) {
                    if (Schema::hasColumn('subscriptions', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }
    }
};
