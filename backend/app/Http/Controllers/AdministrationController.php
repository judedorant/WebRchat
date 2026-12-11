<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Models\UserReport;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AdministrationController extends Controller
{
    public function overview()
    {
        return response()->json(['data' => [
            'members' => User::count(),
            'suspended_members' => User::whereNotNull('suspended_at')->count(),
            'conversations' => Conversation::count(),
            'messages' => Message::count(),
            'open_reports' => UserReport::whereIn('status', ['pending', 'reviewing'])->count(),
            'registration_open' => PlatformSetting::registrationOpen(),
        ]]);
    }

    public function reports(Request $request)
    {
        $query = $request->validate([
            'status' => ['nullable', Rule::in(['pending', 'reviewing', 'resolved', 'dismissed'])],
        ]);

        return UserReport::query()->select(['id', 'reporter_id', 'reported_user_id', 'status', 'reviewed_by', 'reviewed_at', 'created_at'])
            ->when($query['status'] ?? null, fn ($reports, $status) => $reports->where('status', $status))
            ->orderByDesc('id')->cursorPaginate(25)->withQueryString();
    }

    public function report(Request $request, UserReport $report)
    {
        $this->audit($request, 'moderation.report_viewed', UserReport::class, $report->id);

        return response()->json(['data' => $report->only([
            'id', 'reporter_id', 'reported_user_id', 'status', 'reason', 'evidence', 'reviewed_by', 'reviewed_at', 'created_at',
        ])]);
    }

    public function review(Request $request, UserReport $report)
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(['reviewing', 'resolved', 'dismissed'])],
            'reason' => ['required', 'string', 'max:500'],
        ]);

        return DB::transaction(function () use ($data, $report, $request) {
            $locked = UserReport::query()->lockForUpdate()->findOrFail($report->id);
            abort_if(in_array($locked->status, ['resolved', 'dismissed'], true) || $locked->status === $data['status'], 409, 'This report has already reached that stage.');
            $locked->forceFill([
                'status' => $data['status'],
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
            ])->save();
            $this->audit($request, 'moderation.report_'.$data['status'], UserReport::class, $locked->id, ['reason' => $data['reason']]);

            return response()->json(['data' => $locked->only(['id', 'status', 'reviewed_by', 'reviewed_at'])]);
        });
    }

    public function members(Request $request)
    {
        $data = $request->validate(['search' => ['nullable', 'string', 'max:100']]);

        return User::query()->select(['id', 'name', 'suspended_at'])
            ->when($data['search'] ?? null, fn ($users, $search) => $users->where('name', 'like', '%'.addcslashes($search, '%_\\').'%'))
            ->orderBy('id')->cursorPaginate(25)->withQueryString();
    }

    public function accountStatus(Request $request, User $user)
    {
        $data = $request->validate([
            'suspended' => ['required', 'boolean'],
            'reason' => ['required', 'string', 'max:500'],
        ]);

        return DB::transaction(function () use ($data, $request, $user) {
            $target = User::query()->lockForUpdate()->findOrFail($user->id);
            abort_if($target->hasRole('admin'), 403, 'Administrator accounts cannot be moderated here.');
            $suspended = $request->boolean('suspended');
            if ($suspended !== (bool) $target->suspended_at) {
                $target->forceFill([
                    'suspended_at' => $suspended ? now() : null,
                    'auth_version' => $target->auth_version + 1,
                ])->save();
                $target->sessions()->whereNull('revoked_at')->update(['revoked_at' => now()]);
                $this->audit($request, $suspended ? 'moderation.account_suspended' : 'moderation.account_reactivated', User::class, $target->id, ['reason' => $data['reason']]);
            }

            return response()->json(['data' => $target->only(['id', 'name', 'suspended_at'])]);
        });
    }

    public function settings(Request $request)
    {
        $request->validate(['registration_open' => ['required', 'boolean']]);
        $open = $request->boolean('registration_open');
        DB::transaction(function () use ($open, $request) {
            $setting = PlatformSetting::firstOrCreate(['key' => 'registration_open'], ['value' => true]);
            $setting = PlatformSetting::query()->lockForUpdate()->findOrFail($setting->key);
            if ($setting->value !== $open) {
                $setting->forceFill(['value' => $open, 'updated_by' => $request->user()->id])->save();
                $this->audit($request, 'platform.registration_changed', PlatformSetting::class, null, ['registration_open' => $open]);
            }
        });

        return response()->json(['data' => ['registration_open' => $open]]);
    }

    public function auditTrail()
    {
        return AuditLog::query()->where(fn ($logs) => $logs->where('action', 'like', 'moderation.%')->orWhere('action', 'like', 'platform.%'))
            ->orderByDesc('id')->cursorPaginate(25);
    }

    private function audit(Request $request, string $action, string $subject, ?int $id, array $metadata = []): void
    {
        AuditLog::forceCreate([
            'actor_id' => $request->user()->id,
            'action' => $action,
            'subject_type' => $subject,
            'subject_id' => $id,
            'metadata' => $metadata,
        ]);
    }
}
