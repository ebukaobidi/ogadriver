<?php

namespace App\Console\Commands;

use App\Models\Subscription;
use App\Models\Transaction;
use App\Models\Wallet;
use App\Support\Money;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class ReconcileFinancialHistory extends Command
{
    protected $signature = 'app:reconcile-financial-history
                            {--owner-confirm= : Required owner-approved reconciliation authorization token}
                            {--json : Emit machine-readable JSON only}';

    protected $description = 'Read-only owner-controlled financial reconciliation report.';

    public function handle(): int
    {
        if ($this->option('owner-confirm') !== 'approved') {
            $this->error('Owner confirmation required: --owner-confirm=approved');
            return self::FAILURE;
        }

        $report = [
            'mode' => 'read-only',
            'wallet_accounting_inconsistencies' => [],
            'duplicate_financial_references' => [],
            'missing_financial_references' => [],
            'unresolved_payouts' => [],
            'unlinked_subscription_payments' => [],
            'ambiguous_historical_entitlements' => [],
            'unclassified_transactions' => [],
            'refund_link_inconsistencies' => [],
            'reserved_restricted_discrepancies' => [],
        ];

        foreach (Wallet::with('transactions')->get() as $wallet) {
            $total = Money::toKobo($wallet->balance);
            $available = Money::toKobo($wallet->available_balance);
            $reserved = Money::toKobo($wallet->reserved_balance ?? 0);
            $restricted = Money::toKobo($wallet->restricted_balance ?? 0);
            if ($available < 0 || $total < 0 || $reserved < 0 || $restricted < 0) {
                $report['wallet_accounting_inconsistencies'][] = [
                    'wallet_id' => $wallet->id,
                    'issue' => 'negative_balance_or_reservation',
                    'total_kobo' => $total,
                    'available_kobo' => $available,
                    'reserved_kobo' => $reserved,
                    'restricted_kobo' => $restricted,
                ];
            }
            if ($available + $restricted > $total) {
                $report['reserved_restricted_discrepancies'][] = [
                    'wallet_id' => $wallet->id,
                    'total_kobo' => $total,
                    'available_kobo' => $available,
                    'reserved_kobo' => $reserved,
                    'restricted_kobo' => $restricted,
                ];
            }
            $pendingReserved = Transaction::where('wallet_id', $wallet->id)
                ->where('category', 'withdrawal')
                ->where('status', 'pending')
                ->get()
                ->sum(fn (Transaction $tx) => Money::toKobo($tx->amount));
            if ($reserved !== (int) $pendingReserved) {
                $report['reserved_restricted_discrepancies'][] = [
                    'wallet_id' => $wallet->id,
                    'issue' => 'reserved_balance_mismatch_pending_payouts',
                    'reserved_kobo' => $reserved,
                    'pending_payout_kobo' => (int) $pendingReserved,
                ];
            }
        }

        $duplicateReferences = DB::table('transactions')
            ->select('reference', DB::raw('COUNT(*) as occurrence_count'))
            ->groupBy('reference')
            ->havingRaw('COUNT(*) > 1')
            ->get();
        foreach ($duplicateReferences as $row) {
            $report['duplicate_financial_references'][] = [
                'reference' => $row->reference,
                'occurrences' => (int) $row->occurrence_count,
            ];
        }

        foreach (Transaction::whereNull('reference')->orWhere('reference', '')->get() as $tx) {
            $report['missing_financial_references'][] = ['transaction_id' => $tx->id];
        }

        foreach (Transaction::whereIn('status', ['pending', 'pending_reconciliation'])
            ->whereIn('category', ['withdrawal', 'payout'])
            ->get() as $tx) {
            $report['unresolved_payouts'][] = [
                'transaction_id' => $tx->id,
                'reference' => $tx->reference,
                'amount_kobo' => Money::toKobo($tx->amount),
            ];
        }

        foreach (Subscription::whereNotNull('payment_reference')
            ->where(function ($query) {
                $query->whereNull('transaction_id');
            })
            ->get() as $subscription) {
            $report['unlinked_subscription_payments'][] = [
                'subscription_id' => $subscription->id,
                'payment_reference' => $subscription->payment_reference,
            ];
        }

        foreach (Subscription::whereNotNull('service_category')
            ->where(function ($query) {
                $query->whereNull('payment_status')
                    ->orWhere('payment_status', '')
                    ->orWhereIn('payment_status', ['pending', 'unverified', 'failed']);
            })
            ->get() as $subscription) {
            $report['ambiguous_historical_entitlements'][] = [
                'subscription_id' => $subscription->id,
                'service_category' => $subscription->service_category,
                'payment_status' => $subscription->payment_status,
            ];
        }

        $classified = ['deposit', 'withdrawal', 'payout', 'subscription', 'refund', 'reversal', 'escrow', 'commission', 'job_payment', 'hire_points', 'loyalty'];
        foreach (Transaction::whereNotIn('category', $classified)->orWhereNull('category')->get() as $tx) {
            $report['unclassified_transactions'][] = [
                'transaction_id' => $tx->id,
                'reference' => $tx->reference,
                'category' => $tx->category,
            ];
        }

        foreach (Transaction::where('category', 'refund')->get() as $refund) {
            if (!$refund->original_transaction_id && !str_contains((string) $refund->description, 'for ')) {
                $report['refund_link_inconsistencies'][] = [
                    'transaction_id' => $refund->id,
                    'reference' => $refund->reference,
                    'issue' => 'no_authoritative_original_transaction_link',
                ];
            }
        }

        $json = json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
        if ($this->option('json')) {
            $this->line($json);
            return self::SUCCESS;
        }

        foreach ($report as $section => $items) {
            $this->line(strtoupper(str_replace('_', ' ', $section)) . ': ' . count($items));
            foreach ($items as $item) {
                $this->line('  ' . json_encode($item, JSON_UNESCAPED_SLASHES));
            }
        }
        return self::SUCCESS;
    }
}
