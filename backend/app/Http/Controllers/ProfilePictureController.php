<?php

namespace App\Http\Controllers;

use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Throwable;

class ProfilePictureController extends Controller
{
    public function show(User $user): BinaryFileResponse
    {
        Gate::authorize('view', $user);
        $disk = Storage::disk('local');
        abort_unless($user->avatar_path && $disk->exists($user->avatar_path), 404);

        return response()->file($disk->path($user->avatar_path), [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'",
        ]);
    }

    public function store(Request $request): UserResource
    {
        $this->authorizeChange($request);
        $request->validate([
            'image' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120', 'dimensions:max_width=4096,max_height=4096'],
        ]);
        $path = $request->file('image')->store('profile-pictures', 'local');
        abort_unless($path, 500, 'Unable to save the profile picture.');

        return $this->replace($request->user(), $path);
    }

    public function destroy(Request $request): UserResource
    {
        $this->authorizeChange($request);

        return $this->replace($request->user(), null);
    }

    private function authorizeChange(Request $request): void
    {
        $user = $request->user();
        Gate::authorize('update', $user);
        abort_unless($request->header('X-Chat-Account', (string) $user->id) === (string) $user->id, 403);
    }

    private function replace(User $user, ?string $path): UserResource
    {
        $disk = Storage::disk('local');
        try {
            [$updated, $previous] = DB::transaction(function () use ($user, $path) {
                $updated = User::query()->lockForUpdate()->findOrFail($user->id);
                abort_if($updated->suspended_at, 403);
                $previous = $updated->avatar_path;
                $updated->forceFill(['avatar_path' => $path])->save();

                return [$updated, $previous];
            });
        } catch (Throwable $error) {
            if ($path) {
                $disk->delete($path);
            }

            throw $error;
        }

        if ($previous) {
            $disk->delete($previous);
        }

        return new UserResource($updated);
    }
}
