import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import {
  createVerification,
  deleteVerification,
  getVerificationInfo,
  IUpsertVerification,
  IVerificationListParams,
  listVerifications,
  updateVerification,
  verifyPage,
} from "../services/page-verification-service.ts";

export const VERIFICATION_INFO_KEY = "community-page-verification";
export const VERIFICATION_LIST_KEY = "community-verification-list";

export function usePageVerificationInfo(pageId: string | undefined) {
  return useQuery({
    queryKey: [VERIFICATION_INFO_KEY, pageId],
    queryFn: () => getVerificationInfo(pageId as string),
    enabled: !!pageId,
    staleTime: 30 * 1000,
  });
}

export function useVerificationList(params: IVerificationListParams) {
  return useQuery({
    queryKey: [VERIFICATION_LIST_KEY, params],
    queryFn: () => listVerifications(params),
    placeholderData: keepPreviousData,
  });
}

function useVerificationMutation<T>(
  pageId: string,
  fn: (vars: T) => Promise<unknown>,
  successMessage: string,
) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [VERIFICATION_INFO_KEY, pageId] });
      qc.invalidateQueries({ queryKey: [VERIFICATION_LIST_KEY] });
      notifications.show({ message: t(successMessage) });
    },
    onError: (err: any) => {
      notifications.show({
        message: err?.response?.data?.message ?? t("Something went wrong"),
        color: "red",
      });
    },
  });
}

export const useCreateVerificationMutation = (pageId: string) =>
  useVerificationMutation(
    pageId,
    (d: IUpsertVerification) => createVerification(d),
    "Verification enabled",
  );

export const useUpdateVerificationMutation = (pageId: string) =>
  useVerificationMutation(
    pageId,
    (d: IUpsertVerification) => updateVerification(d),
    "Verification updated",
  );

export const useDeleteVerificationMutation = (pageId: string) =>
  useVerificationMutation(
    pageId,
    () => deleteVerification(pageId),
    "Verification removed",
  );

export const useVerifyPageMutation = (pageId: string) =>
  useVerificationMutation(pageId, () => verifyPage(pageId), "Page verified");
