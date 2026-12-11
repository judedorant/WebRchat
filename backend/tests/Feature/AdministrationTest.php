<?php

namespace Tests\Feature;

use App\Models\Conversation;
use App\Models\Role;
use App\Models\User;
use App\Models\UserReport;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Tests\TestCase;

class AdministrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_report_review_is_scoped_audited_and_cannot_reopen_closed_reports(): void
    {
        $member = User::factory()->create();
        $other = User::factory()->create();
        $conversation = Conversation::forceCreate(['type' => 'group', 'name' => 'Private conversation', 'created_by' => $member->id]);
        $report = UserReport::forceCreate([
            'reporter_id' => $member->id, 'reported_user_id' => $other->id,
            'reason' => 'Member report', 'status' => 'pending', 'evidence' => ['body' => 'Selected evidence'],
        ]);
        $this->withHeader('Origin', 'http://localhost:5173');
        $this->getJson('/api/v1/admin/reports')->assertUnauthorized();
        $this->login($member);
        $this->getJson('/api/v1/admin/reports/'.$report->id)->assertForbidden();
        $this->postJson('/api/v1/logout')->assertNoContent();
        Auth::forgetGuards();
        $admin = $this->admin();
        $this->login($admin);
        $this->getJson('/api/v1/admin/access')->assertOk()->assertJsonPath('data.open_reports', 1);
        $this->getJson('/api/v1/admin/reports?status=pending')->assertOk()->assertJsonMissingPath('data.0.evidence');
        $this->getJson('/api/v1/admin/reports/'.$report->id)->assertOk()->assertJsonPath('data.evidence.body', 'Selected evidence');
        $this->getJson('/api/v1/conversations/'.$conversation->id.'/messages')->assertForbidden();
        $this->patchJson('/api/v1/admin/reports/'.$report->id, ['status' => 'resolved', 'reason' => 'Reviewed selected evidence'])->assertOk();
        $this->patchJson('/api/v1/admin/reports/'.$report->id, ['status' => 'reviewing', 'reason' => 'Reopen'])->assertConflict();
        $this->assertDatabaseHas('audit_logs', ['actor_id' => $admin->id, 'subject_id' => $report->id, 'action' => 'moderation.report_viewed']);
        $this->getJson('/api/v1/admin/audit')->assertOk()->assertJsonPath('data.0.metadata.reason', 'Reviewed selected evidence')->assertDontSee('Selected evidence');
    }

    public function test_admin_suspension_revokes_sessions_and_registration_setting_is_enforced(): void
    {
        $member = User::factory()->create();
        $admin = $this->admin();
        $this->withHeader('Origin', 'http://localhost:5173');
        $this->login($member);
        $session = $member->sessions()->firstOrFail();
        $this->postJson('/api/v1/logout')->assertNoContent();
        // Keep a separate device session active while acting as the administrator.
        $session->forceFill(['revoked_at' => null])->save();
        Auth::forgetGuards();
        $this->login($admin);
        $change = ['suspended' => true, 'reason' => 'Policy violation'];
        $this->patchJson('/api/v1/admin/members/'.$admin->id, $change)->assertForbidden();
        $this->patchJson('/api/v1/admin/members/'.$member->id, $change)->assertOk();
        $this->assertNotNull($session->fresh()->revoked_at);
        $this->assertNotNull($member->fresh()->suspended_at);
        $this->patchJson('/api/v1/admin/members/'.$member->id, ['suspended' => false, 'reason' => 'Appeal reviewed'])->assertOk();
        $this->assertNull($member->fresh()->suspended_at);
        $this->assertNotNull($session->fresh()->revoked_at);
        $this->putJson('/api/v1/admin/settings', ['registration_open' => false])->assertOk();
        $this->postJson('/api/v1/logout')->assertNoContent();
        Auth::forgetGuards();
        $this->postJson('/api/v1/register', [
            'name' => 'New member', 'email' => 'new-admin-test@example.test',
            'password' => 'StrongPassword123!', 'password_confirmation' => 'StrongPassword123!',
        ])->assertForbidden();
    }

    public function test_retention_preview_and_cleanup_preserve_open_and_recent_evidence(): void
    {
        $reporter = User::factory()->create();
        $target = User::factory()->create();
        $attributes = ['reporter_id' => $reporter->id, 'reported_user_id' => $target->id, 'reason' => 'Report', 'evidence' => ['body' => 'Snapshot']];
        $expired = UserReport::forceCreate($attributes + ['status' => 'resolved', 'reviewed_at' => now()->subDays(100)]);
        $open = UserReport::forceCreate($attributes + ['status' => 'reviewing', 'reviewed_at' => now()->subDays(100)]);
        $recent = UserReport::forceCreate($attributes + ['status' => 'dismissed', 'reviewed_at' => now()->subDay()]);
        $this->artisan('app:prune-report-evidence')->assertSuccessful();
        $this->assertNotNull($expired->fresh()->evidence);
        $this->artisan('app:prune-report-evidence', ['--apply' => true])->assertSuccessful();
        $this->assertNull($expired->fresh()->evidence);
        $this->assertNotNull($open->fresh()->evidence);
        $this->assertNotNull($recent->fresh()->evidence);
    }

    private function admin(): User
    {
        $admin = User::factory()->create();
        $admin->roles()->attach(Role::firstOrCreate(['name' => 'admin']));

        return $admin;
    }

    private function login(User $user): void
    {
        $this->postJson('/api/v1/login', ['email' => $user->email, 'password' => 'password'])->assertOk();
    }
}
