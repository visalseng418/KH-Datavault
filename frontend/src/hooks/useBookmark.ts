import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { darkToast } from '@/components/ui/dark-toast';
import { datasetsApi } from '@/api/datasets';
import { useAuthStore } from '@/store/auth.store';

export function useBookmark(datasetId: string, initialHasBookmarked: boolean) {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [bookmarked, setBookmarked] = useState(initialHasBookmarked);
  const [isPending, setIsPending] = useState(false);

  useEffect(() => {
    setBookmarked(initialHasBookmarked);
  }, [initialHasBookmarked]);

  const toggleBookmark = async () => {
    if (!user) {
      window.location.href = '/api/auth/google';
      return;
    }
    if (isPending) return;

    const prev = bookmarked;
    setBookmarked(!prev);
    setIsPending(true);

    if (!prev) {
      darkToast('Dataset added to bookmarks!', {
        action: { label: 'View', onClick: () => navigate('/dashboard?tab=bookmarks') },
      });
    } else {
      darkToast('Dataset removed from bookmark');
    }

    try {
      const result = await datasetsApi.bookmark(datasetId);
      setBookmarked(result.bookmarked);
    } catch {
      setBookmarked(prev);
      toast.error('Failed to update bookmark. Please try again.');
    } finally {
      setIsPending(false);
    }
  };

  return { bookmarked, toggleBookmark, isPending };
}
