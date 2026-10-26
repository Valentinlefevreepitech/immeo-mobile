import React from 'react';
import { renderHook } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAg } from '@/hooks/useAg';

jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('@/stores/authStore', () => ({
  useAuthStore: (selector: (s: { user: null }) => unknown) => selector({ user: null }),
}));

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useAg', () => {
  it('never falls back to fixture data', () => {
    const { result } = renderHook(() => useAg(), { wrapper: createWrapper() });

    expect(result.current.ag).toBeNull();
    expect(result.current.resolutions).toEqual([]);
    expect(result.current.etat).toBeNull();
    expect(result.current.recap).toBeNull();
  });

  it('does not query anything without a user', () => {
    const { result } = renderHook(() => useAg(), { wrapper: createWrapper() });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.estGestionnaire).toBe(false);
  });
});
