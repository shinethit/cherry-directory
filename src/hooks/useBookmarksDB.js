import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { handleSupabaseError } from '../lib/errorHandler';

const BOOKMARKS_QUERY_KEY = 'bookmarks';

// Stable select identity (v9.46 resize-hang fix): an inline arrow
// here is a NEW function on every render, so React Query re-runs
// select on every setOptions, producing a NEW Set each time; the
// changed data identity notifies subscribers, which re-render,
// which creates another select... Crossing the 768 breakpoint on
// Home (left-rail categories observer enabling) started that cycle
// and hung the renderer. A module-level function keeps one
// identity, so select re-runs only when the data itself changes.
const toBookmarkedSet = (data) => new Set(Array.isArray(data) ? data : []);

// NOTE: useBookmarks (list all) was deleted in v9.3 — zero consumers;
// pages read bookmark state via useIsBookmarked only.

/**
 * Batched bookmark state for a whole list — UI4 (v9.20).
 * Each ListingCard/PostCard used to mount its own useIsBookmarked query
 * (20 cards = 20 bookmark queries per list page on slow mobile). One
 * `.in()` query per list replaces them; cards take an optional
 * `bookmarked` prop and skip their per-card query when it is given.
 * The add/remove mutations invalidate the whole 'bookmarks' prefix on
 * success, so this set refetches after a toggle.
 */
export const useBookmarkedSet = (ids, targetType = 'listing') => {
  const { user } = useAuth();
  const sortedIds = [...new Set((ids || []).filter(Boolean))].sort();

  return useQuery({
    queryKey: [BOOKMARKS_QUERY_KEY, user?.id, 'set', targetType, sortedIds.join(',')],
    queryFn: async () => {
      if (!user || sortedIds.length === 0) return [];

      const { data, error } = await supabase
        .from('bookmarks')
        .select('target_id')
        .eq('user_id', user.id)
        .eq('target_type', targetType)
        .in('target_id', sortedIds);

      if (error) throw error;
      return (data || []).map(r => r.target_id);
    },
    // v9.24: the query cache is persisted to localStorage as JSON
    // (PersistQueryClientProvider, main.jsx — the persister's default
    // serialize is JSON.stringify). A Set serializes to '{}', so a
    // restored entry was a plain object with no .has — Home crashed
    // with "ne.has is not a function" on every load until the entry
    // went stale (staleTime 5 min, so even Retry re-crashed). Store an
    // ARRAY (JSON-safe) and convert to a Set here; the select also
    // normalizes legacy '{}' entries (and any other non-array) to an
    // empty Set, so the failing stored state can never throw again.
    select: toBookmarkedSet,
    enabled: !!user && sortedIds.length > 0,
  });
};

/**
 * Check if a listing is bookmarked
 */
export const useIsBookmarked = (listingId, targetType = 'listing') => {
  const { user } = useAuth();

  return useQuery({
    queryKey: [BOOKMARKS_QUERY_KEY, user?.id, listingId, targetType],
    queryFn: async () => {
      if (!user || !listingId) return false;

      const { data, error } = await supabase
        .from('bookmarks')
        .select('id')
        .eq('user_id', user.id)
        .eq('target_type', targetType)
        .eq('target_id', listingId)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') {
        throw error;
      }

      return !!data;
    },
    enabled: !!user && !!listingId,
  });
};

/**
 * Add bookmark
 * Upsert on the unique(user_id, target_type, target_id) constraint, so a
 * double-tap that reads bookmarked=false twice cannot hit the constraint
 * with a raw error toast. Optimistic: the icon flips immediately and rolls
 * back on error.
 */
export const useAddBookmark = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ targetId, targetType = 'listing' }) => {
      if (!user) {
        throw new Error('အသုံးပြုသူ လက်ခြင်းမထည့်သွင်းရသေးပါ။');
      }

      const { data, error } = await supabase
        .from('bookmarks')
        .upsert(
          [
            {
              user_id: user.id,
              target_type: targetType,
              target_id: targetId,
            },
          ],
          { onConflict: 'user_id,target_type,target_id' }
        )
        .select()
        .single();

      if (error) {
        handleSupabaseError(error, 'Add Bookmark');
        throw error;
      }

      return data;
    },
    onMutate: async ({ targetId, targetType = 'listing' }) => {
      const key = [BOOKMARKS_QUERY_KEY, user?.id, targetId, targetType];
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData(key);
      queryClient.setQueryData(key, true);
      return { key, previous };
    },
    onError: (_err, _vars, context) => {
      if (context) queryClient.setQueryData(context.key, context.previous);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [BOOKMARKS_QUERY_KEY] });
    },
  });
};

/**
 * Remove bookmark — optimistic (icon flips immediately, rolls back on error).
 */
export const useRemoveBookmark = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ targetId, targetType = 'listing' }) => {
      if (!user) {
        throw new Error('အသုံးပြုသူ လက်ခြင်းမထည့်သွင်းရသေးပါ။');
      }

      const { error } = await supabase
        .from('bookmarks')
        .delete()
        .eq('user_id', user.id)
        .eq('target_type', targetType)
        .eq('target_id', targetId);

      if (error) {
        handleSupabaseError(error, 'Remove Bookmark');
        throw error;
      }
    },
    onMutate: async ({ targetId, targetType = 'listing' }) => {
      const key = [BOOKMARKS_QUERY_KEY, user?.id, targetId, targetType];
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData(key);
      queryClient.setQueryData(key, false);
      return { key, previous };
    },
    onError: (_err, _vars, context) => {
      if (context) queryClient.setQueryData(context.key, context.previous);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [BOOKMARKS_QUERY_KEY] });
    },
  });
};

/**
 * Toggle bookmark
 */
// useToggleBookmark removed — broken. Use useAddBookmark + useRemoveBookmark separately.

