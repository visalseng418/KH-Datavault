import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { datasetsApi } from '@/api/datasets';
import { useAuthStore } from '@/store/auth.store';

export function useUpvote(datasetId: string, initialCount: number, initialHasUpvoted: boolean) {
  const { user } = useAuthStore();
  const [upvoted, setUpvoted] = useState(initialHasUpvoted);
  const [count, setCount] = useState(initialCount);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [isPending, setIsPending] = useState(false);

  // Sync with props only before the user has interacted.
  // This handles DatasetDetail where dataset is null on first render.
  useEffect(() => {
    if (!hasInteracted) {
      setCount(initialCount);
      setUpvoted(initialHasUpvoted);
    }
  }, [initialCount, initialHasUpvoted, hasInteracted]);

  const toggleUpvote = async () => {
    if (!user) {
      toast.info('Sign in to upvote datasets.');
      return;
    }
    if (isPending) return;

    const prevUpvoted = upvoted;
    const prevCount = count;
    setHasInteracted(true);
    setUpvoted(!prevUpvoted);
    setCount(prevUpvoted ? count - 1 : count + 1);
    setIsPending(true);

    try {
      const result = await datasetsApi.upvote(datasetId);
      setUpvoted(result.upvoted);
      setCount(result.upvoteCount);
    } catch {
      setUpvoted(prevUpvoted);
      setCount(prevCount);
      toast.error('Failed to update upvote. Please try again.');
    } finally {
      setIsPending(false);
    }
  };

  return { upvoted, count, toggleUpvote, isPending };
}
