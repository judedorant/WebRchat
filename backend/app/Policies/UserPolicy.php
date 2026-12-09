<?php

namespace App\Policies;

use App\Models\User;

class UserPolicy
{
    public function view(User $user, User $target): bool
    {
        return ! $user->suspended_at
            && ! $target->suspended_at;
    }

    public function update(User $user, User $target): bool
    {
        return ! $user->suspended_at && $user->id === $target->id;
    }
}
