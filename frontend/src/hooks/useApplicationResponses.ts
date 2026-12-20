import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { throwErrorToast } from "@/components/toasts/ErrorToast";
import { throwSuccessToast } from "@/components/toasts/SuccessToast";
import { trpc } from "@/config/trpc";

import { useAuth } from "./useAuth";

export function useMyApplicationResponses() {
  const { isAuthed, isLoading } = useAuth();

  return useQuery({
    ...trpc.application.mine.queryOptions(),
    enabled: !isLoading && isAuthed,
    initialData: [],
  });
}

export function useMyApplicationResponseAndForm(formId?: string) {
  const { isLoading, isAuthed } = useAuth();

  return useQuery({
    ...trpc.application.getOrCreate.queryOptions(
      formId ? { formId } : skipToken,
    ),
    enabled: !isLoading && isAuthed,
  });
}

export function useApplicationResponse(responseId?: string) {
  return useQuery(
    trpc.application.get.queryOptions(
      responseId ? { id: responseId } : skipToken,
    ),
  );
}

export function useReopenApplication() {
  const queryClient = useQueryClient();

  return useMutation(
    trpc.application.reopen.mutationOptions({
      onSuccess: () => {
        throwSuccessToast("Application re-opened!");
      },
      onError: (error) => {
        throwErrorToast(`Failed to re-open application! (${error.message})`);
      },
      onSettled: () => {
        for (const queryKey of [
          trpc.rows.pathKey(),
          trpc.application.pathKey(),
          trpc.status.pathKey(),
          trpc.reviewAssignments.pathKey(),
          trpc.interviewAssignments.pathKey(),
          trpc.reviewData.pathKey(),
          trpc.interviewData.pathKey(),
        ]) {
          queryClient.invalidateQueries({ queryKey });
        }
      },
    }),
  );
}
