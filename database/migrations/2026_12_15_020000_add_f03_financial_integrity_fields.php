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
                if (!Schema::hasColumn('users', 'bank_name')) {
                    $table->string('bank_name', 120)->nullable();
                }
                if (!Schema::hasColumn('users', 'bank_code')) {
                    $table->string('bank_code', 30)->nullable();
                }
                if (!Schema::hasColumn('users', 'account_number')) {
                    $table->string('account_number', 30)->nullable();
                }
                if (!Schema::hasColumn('users', 'account_name')) {
                    $table->string('account_name', 150)->nullable();
                }
            });
        }
        if (Schema::hasTable('wallets')) {
            Schema::table('wallets', function (Blueprint $table) {
                if (!Schema::hasColumn('wallets', 'status')) {
                    $table->string('status', 32)->nullable()->after('currency');
                }
                if (!Schema::hasColumn('wallets', 'reserved_balance')) {
                    $table->decimal('reserved_balance', 15, 2)->default(0);
                }
                if (!Schema::hasColumn('wallets', 'restricted_balance')) {
                    $table->decimal('restricted_balance', 15, 2)->default(0);
                }
            });
        }

        if (Schema::hasTable('payments')) {
            Schema::table('payments', function (Blueprint $table) {
                if (!Schema::hasColumn('payments', 'settlement_reference')) {
                    $table->string('settlement_reference', 128)->nullable()->index();
                }
                if (!Schema::hasColumn('payments', 'settled_at')) {
                    $table->timestamp('settled_at')->nullable();
                }
            });
        }

        if (Schema::hasTable('driver_payouts')) {
            Schema::table('driver_payouts', function (Blueprint $table) {
                if (!Schema::hasColumn('driver_payouts', 'provider_reference')) {
                    $table->string('provider_reference', 128)->nullable()->index();
                }
                if (!Schema::hasColumn('driver_payouts', 'submitted_at')) {
                    $table->timestamp('submitted_at')->nullable();
                }
                if (!Schema::hasColumn('driver_payouts', 'settled_at')) {
                    $table->timestamp('settled_at')->nullable();
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('users')) {
            Schema::table('users', function (Blueprint $table) {
                foreach (['bank_name', 'bank_code', 'account_number', 'account_name'] as $column) {
                    if (Schema::hasColumn('users', $column)) {
                        $table->dropColumn($column);
                    }
                }
            });
        }
        if (Schema::hasTable('driver_payouts')) {
            Schema::table('driver_payouts', function (Blueprint $table) {
                foreach (['provider_reference', 'submitted_at', 'settled_at'] as $column) {
                    if (Schema::hasColumn('driver_payouts', $column)) {
                        $table->dropColumn($column);
                    }
                }
            });
        }
        if (Schema::hasTable('payments')) {
            Schema::table('payments', function (Blueprint $table) {
                foreach (['settlement_reference', 'settled_at'] as $column) {
                    if (Schema::hasColumn('payments', $column)) {
                        $table->dropColumn($column);
                    }
                }
            });
        }
        if (Schema::hasTable('wallets')) {
            Schema::table('wallets', function (Blueprint $table) {
                foreach (['status', 'reserved_balance', 'restricted_balance'] as $column) {
                    if (Schema::hasColumn('wallets', $column)) {
                        $table->dropColumn($column);
                    }
                }
            });
        }
    }
};
