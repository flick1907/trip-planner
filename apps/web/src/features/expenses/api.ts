import type {
  Balances,
  CreateExpenseInput,
  CreateSettlementInput,
  Expense,
  Settlement,
} from '@rendezvous/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

const k = (tripId: string, part?: string) => ['trip', tripId, 'money', ...(part ? [part] : [])];

export const useExpenses = (tripId: string) =>
  useQuery({
    queryKey: k(tripId, 'expenses'),
    queryFn: () => api<Expense[]>(`/trips/${tripId}/expenses`),
  });
export const useBalances = (tripId: string) =>
  useQuery({
    queryKey: k(tripId, 'balances'),
    queryFn: () => api<Balances>(`/trips/${tripId}/balances`),
  });
export const useSettlements = (tripId: string) =>
  useQuery({
    queryKey: k(tripId, 'settlements'),
    queryFn: () => api<Settlement[]>(`/trips/${tripId}/settlements`),
  });

/** Every money mutation refreshes the whole ledger: balances depend on all of it. */
function useMoneyMutation<I, O>(tripId: string, fn: (input: I) => Promise<O>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: k(tripId) }),
  });
}

export const useAddExpense = (tripId: string) =>
  useMoneyMutation(tripId, (body: CreateExpenseInput) =>
    api<Expense>(`/trips/${tripId}/expenses`, { method: 'POST', body }),
  );
export const useVoidExpense = (tripId: string) =>
  useMoneyMutation(tripId, (id: string) =>
    api<Expense>(`/trips/${tripId}/expenses/${id}/void`, { method: 'POST' }),
  );
export const useSettle = (tripId: string) =>
  useMoneyMutation(tripId, (body: CreateSettlementInput) =>
    api<Settlement>(`/trips/${tripId}/settlements`, { method: 'POST', body }),
  );
export const useDecideSettlement = (tripId: string) =>
  useMoneyMutation(tripId, ({ id, decision }: { id: string; decision: 'confirm' | 'reject' }) =>
    api<Settlement>(`/trips/${tripId}/settlements/${id}/${decision}`, { method: 'POST' }),
  );
