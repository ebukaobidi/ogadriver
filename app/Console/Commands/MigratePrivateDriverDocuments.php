<?php

namespace App\Console\Commands;

use App\Models\DriverDocument;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

/**
 * Controlled migration tool for moving historical sensitive driver documents
 * from the public disk to the private local disk.
 *
 * Defaults to --dry-run. Never modifies production files unless --execute is explicitly passed.
 */
class MigratePrivateDriverDocuments extends Command
{
    protected $signature = 'app:migrate-private-documents
                            {--dry-run : Inventory and verify without moving or deleting files (default)}
                            {--execute : Actually copy files to private local disk and verify SHA-256 checksums}
                            {--delete-source : Delete source file on public disk only after SHA-256 verification succeeds}';

    protected $description = 'Audit and safely migrate historical sensitive driver documents from public disk to private local disk.';

    public const SENSITIVE_TYPES = [
        'drivers_license',
        'government_id',
        'nin_slip',
        'profile_photo',
        'medical_certificate',
        'police_clearance',
        'guarantor_form_a',
        'guarantor_form_b',
        'guarantor_a_id',
        'guarantor_b_id',
        'lasdri_card',
    ];

    public function handle(): int
    {
        $execute = (bool) $this->option('execute');
        $deleteSource = $execute && (bool) $this->option('delete-source');
        $mode = $execute ? 'EXECUTE' : 'DRY-RUN';

        $this->info("[{$mode}] Scanning sensitive driver documents...");

        $docs = DriverDocument::whereIn('document_type', self::SENSITIVE_TYPES)->get();
        $stats = [
            'total_checked' => 0,
            'already_private' => 0,
            'public_found' => 0,
            'migrated' => 0,
            'missing' => 0,
            'failed' => 0,
        ];

        $publicDisk = Storage::disk('public');
        $privateDisk = Storage::disk('local');

        foreach ($docs as $doc) {
            $stats['total_checked']++;
            $path = (string) $doc->file_path;

            if ($path === '' || str_contains($path, '..') || str_starts_with($path, '/')) {
                $stats['failed']++;
                Log::warning('Private document migration rejected unsafe path', ['document_id' => $doc->id]);
                continue;
            }

            $inPrivate = $privateDisk->exists($path);
            $inPublic = $publicDisk->exists($path);

            if ($inPrivate && !$inPublic) {
                $stats['already_private']++;
                continue;
            }

            if (!$inPrivate && !$inPublic) {
                $stats['missing']++;
                continue;
            }

            // Phase 03: Detect simultaneous public + private copies and verify checksums
            if ($inPrivate && $inPublic) {
                $stats['public_found']++;
                $pubHash = hash('sha256', $publicDisk->get($path));
                $privHash = hash('sha256', $privateDisk->get($path));

                if (!$execute) {
                    $matchLabel = hash_equals($pubHash, $privHash) ? 'CHECKSUM_MATCH' : 'CHECKSUM_MISMATCH';
                    $this->line("  [DRY-RUN] Dual copy detected doc #{$doc->id} ({$matchLabel}) -> {$path}");
                    continue;
                }

                if (!hash_equals($pubHash, $privHash)) {
                    $stats['failed']++;
                    Log::error('Private document migration dual-copy checksum mismatch', ['document_id' => $doc->id]);
                    continue;
                }

                if ($deleteSource) {
                    $deleted = $publicDisk->delete($path);
                    if (!$deleted || $publicDisk->exists($path)) {
                        $stats['failed']++;
                        Log::error('Private document migration failed to confirm public deletion', ['document_id' => $doc->id]);
                        continue;
                    }
                    $stats['migrated']++;
                    Log::info('Removed verified duplicate public copy of sensitive driver document', [
                        'document_id' => $doc->id,
                        'driver_id' => $doc->driver_id,
                        'document_type' => $doc->document_type,
                        'sha256' => $privHash,
                        'source_deleted' => true,
                    ]);
                } else {
                    $stats['already_private']++;
                }
                continue;
            }

            $stats['public_found']++;

            if (!$execute) {
                $this->line("  [DRY-RUN] Would migrate doc #{$doc->id} ({$doc->document_type}) -> local:{$path}");
                continue;
            }

            try {
                $bytes = $publicDisk->get($path);
                $srcHash = hash('sha256', $bytes);
                $privateDisk->put($path, $bytes);
                $dstHash = hash('sha256', $privateDisk->get($path));

                if (!hash_equals($srcHash, $dstHash)) {
                    $privateDisk->delete($path);
                    $stats['failed']++;
                    Log::error('Private document migration checksum mismatch', ['document_id' => $doc->id]);
                    continue;
                }

                if ($deleteSource) {
                    $deleted = $publicDisk->delete($path);
                    if (!$deleted || $publicDisk->exists($path)) {
                        $stats['failed']++;
                        Log::error('Private document migration failed to confirm public deletion', ['document_id' => $doc->id]);
                        continue;
                    }
                }

                $stats['migrated']++;
                Log::info('Migrated sensitive driver document to private disk', [
                    'document_id' => $doc->id,
                    'driver_id' => $doc->driver_id,
                    'document_type' => $doc->document_type,
                    'sha256' => $dstHash,
                    'source_deleted' => $deleteSource,
                ]);
            } catch (\Throwable $e) {
                $stats['failed']++;
                Log::error('Private document migration failed', [
                    'document_id' => $doc->id,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        $this->info(sprintf(
            '[%s] Complete: checked=%d already_private=%d public_found=%d migrated=%d missing=%d failed=%d',
            $mode,
            $stats['total_checked'],
            $stats['already_private'],
            $stats['public_found'],
            $stats['migrated'],
            $stats['missing'],
            $stats['failed']
        ));

        return $stats['failed'] > 0 ? self::FAILURE : self::SUCCESS;
    }
}
