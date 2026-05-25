import defaultAvatar from '@/assets/user/default_avatar.webp';
import { cn } from '@/lib/utils';

interface UserAvatarProps {
  name: string;
  avatarUrl: string | null;
  className?: string;
}

export function UserAvatar({ name, avatarUrl, className }: UserAvatarProps) {
  return (
    <img
      src={avatarUrl ?? defaultAvatar}
      alt={name}
      className={cn('rounded-full object-cover', className)}
    />
  );
}
