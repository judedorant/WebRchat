<?php

namespace App\Console\Commands;

use App\Models\UserReport;
use Illuminate\Console\Command;

class PruneReportEvidence extends Command
{
    protected $signature = 'app:prune-report-evidence {--days=90 : Keep reviewed evidence for this many days} {--apply : Remove matching snapshots}';

    protected $description = 'Count or remove expired evidence from closed moderation reports';

    public function handle(): int
    {
        $days = filter_var($this->option('days'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 7, 'max_range' => 3650]]);
        if ($days === false) {
            $this->error('Choose a retention period between 7 and 3650 days.');

            return self::FAILURE;
        }

        $eligible = UserReport::whereIn('status', ['resolved', 'dismissed'])
            ->where('reviewed_at', '<', now()->subDays($days))
            ->whereNotNull('evidence');

        if (! $this->option('apply')) {
            $this->info('Eligible evidence snapshots: '.$eligible->count());

            return self::SUCCESS;
        }

        $this->info('Removed evidence snapshots: '.$eligible->update(['evidence' => null]));

        return self::SUCCESS;
    }
}
