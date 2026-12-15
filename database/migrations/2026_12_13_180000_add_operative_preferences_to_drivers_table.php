<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('drivers') && !Schema::hasColumn('drivers', 'operative_preferences')) {
            Schema::table('drivers', function (Blueprint $table) {
                $table->json('operative_preferences')->nullable()->after('service_mode');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('drivers') && Schema::hasColumn('drivers', 'operative_preferences')) {
            Schema::table('drivers', function (Blueprint $table) {
                $table->dropColumn('operative_preferences');
            });
        }
    }
};
