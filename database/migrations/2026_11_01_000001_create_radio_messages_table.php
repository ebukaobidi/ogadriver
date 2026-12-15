<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('radio_messages', function (Blueprint $table) {
            $table->id();
            $table->string('channel_id', 64)->index();
            $table->unsignedBigInteger('user_id')->index();
            $table->unsignedBigInteger('driver_id')->nullable()->index();
            $table->string('driver_name', 128);
            $table->string('driver_vehicle', 128)->nullable();
            $table->string('location_name', 191)->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->text('audio_url');
            $table->float('duration_seconds', 4, 1)->default(0);
            $table->timestamps();

            $table->index(['channel_id', 'created_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('radio_messages');
    }
};
