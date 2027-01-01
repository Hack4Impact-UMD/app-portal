import type { ApplicantRole } from "@app-portal/shared/constants";
import type { ApplicationInterviewData } from "@app-portal/shared/types";
import type { ColumnDef } from "@tanstack/react-table";
import {
  createColumnHelper,
  getPaginationRowModel,
} from "@tanstack/react-table";
import { UserCheckIcon } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { DataTable } from "@/components/DataTable";
import ApplicantRolePill from "@/components/role-pill/RolePill";
import Spinner from "@/components/Spinner";
import SortableHeader from "@/components/tables/SortableHeader";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { trpcClient } from "@/config/trpc";
import { rubricScoreColor } from "@/utils/scores";

import type { InterviewAssignmentRow } from "./useRows";
import { useRows } from "./useRows";

type ReviewerApplicationsTableProps = {
  search: string;
  rowCount?: number;
  statusFilter: "all" | "completed" | "pending";
  formId: string;
};

export default function ReviewerInterviewsTable({
  search,
  formId,
  rowCount = 20,
  statusFilter = "all",
}: ReviewerApplicationsTableProps) {
  const navigate = useNavigate();

  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: rowCount,
  });

  const handleInterview = useCallback(
    async (
      appInterviewData: ApplicationInterviewData | undefined,
      responseId: string,
      role: ApplicantRole,
    ) => {
      if (appInterviewData) {
        // there's an existing interview, edit it
        navigate(
          `/admin/interview/f/${appInterviewData.applicationFormId}/${responseId}/${appInterviewData.id}`,
        );
      } else {
        const newinterview = await trpcClient.interviewData.create.mutate({
          applicationResponseId: responseId,
          forRole: role,
        });
        navigate(
          `/admin/interview/f/${newinterview.applicationFormId}/${responseId}/${newinterview.id}`,
        );
      }
    },
    [navigate],
  );

  const columnHelper = createColumnHelper<InterviewAssignmentRow>();
  const cols = useMemo(
    () =>
      [
        columnHelper.accessor("index", {
          id: "number",
          header: ({ column }) => {
            return <SortableHeader column={column}>S. NO</SortableHeader>;
          },
          cell: ({ getValue }) => getValue(),
        }),
        columnHelper.accessor("applicantName", {
          id: "applicant-name",
          header: ({ column }) => {
            return <SortableHeader column={column}>APPLICANT</SortableHeader>;
          },
          cell: ({ getValue, row }) => {
            const internal = row.original.applicant.isInternal;

            return (
              <span className="flex items-center gap-1">
                <span>{getValue()}</span>
                {internal && (
                  <Tooltip>
                    <TooltipTrigger>
                      <UserCheckIcon className="text-blue size-4" />
                    </TooltipTrigger>
                    <TooltipContent>Internal Applicant</TooltipContent>
                  </Tooltip>
                )}
              </span>
            );
          },
        }),
        columnHelper.accessor("role", {
          id: "role",
          header: ({ column }) => {
            return <SortableHeader column={column}>ROLE</SortableHeader>;
          },
          cell: ({ getValue }) => <ApplicantRolePill role={getValue()} />,
        }),
        columnHelper.accessor("score", {
          id: "score",
          meta: {
            cellColor: (row) =>
              row.interviewReviewData?.submitted
                ? rubricScoreColor(row.score?.value)
                : undefined,
          },
          header: ({ column }) => {
            return <SortableHeader column={column}>SCORE</SortableHeader>;
          },
          cell: ({ getValue, row }) => {
            const review = row.original.interviewReviewData;
            const score = getValue();
            if (!review?.submitted) {
              return "INC";
            } else {
              return score?.value && score?.outOf
                ? `${score.value.toFixed(2)}/${score.outOf}`
                : `N/A`;
            }
          },
          sortingFn: (a, b) => {
            return (
              (a.original.score?.value ?? 0) - (b.original.score?.value ?? 0)
            );
          },
        }),
        columnHelper.accessor("interviewReviewData", {
          id: "review-status",
          header: ({ column }) => {
            return <SortableHeader column={column}>ACTION</SortableHeader>;
          },
          cell: ({ getValue, row }) => {
            const review = getValue();
            const rowData = row.original;
            if (review) {
              return (
                <Button
                  onClick={() =>
                    handleInterview(review, rowData.responseId, rowData.role)
                  }
                  variant="outline"
                  className="border-2 rounded-full"
                >
                  {review?.submitted ? "View" : "Edit"}
                </Button>
              );
            } else {
              return (
                <Button
                  onClick={() =>
                    handleInterview(review, rowData.responseId, rowData.role)
                  }
                  variant="outline"
                  className="border-2 rounded-full"
                >
                  Score
                </Button>
              );
            }
          },
          sortingFn: (a, b) => {
            const reviewA = a.original.interviewReviewData;
            const reviewB = b.original.interviewReviewData;

            // Determine status: 2 = complete, 1 = in progress, 0 = not started
            const getStatus = (
              review: ApplicationInterviewData | undefined,
            ) => {
              if (!review) return 0; // not started
              if (review.submitted) return 2; // complete
              return 1; // in progress
            };

            return getStatus(reviewA) - getStatus(reviewB);
          },
          filterFn: (row, columnId, filterValue) => {
            const value = row.getValue<ApplicationInterviewData | undefined>(
              columnId,
            );

            const isInterviewData = (
              v: unknown,
            ): v is ApplicationInterviewData =>
              typeof v === "object" && v !== null && "submitted" in v;

            if (filterValue === "all") return true;
            else if (filterValue === "pending")
              return !isInterviewData(value) || value.submitted === false;
            else if (filterValue === "completed")
              return isInterviewData(value) && value.submitted === true;
            else return true;
          },
        }),
      ] as ColumnDef<InterviewAssignmentRow>[],
    [columnHelper, handleInterview],
  );

  const { data: rows, isPending, error } = useRows(formId);

  if (isPending || !rows)
    return (
      <div className="flex items-center justify-center p-4 w-full h-full">
        <Spinner />
      </div>
    );
  if (error) return <p>Something went wrong: {error.message}</p>;

  return (
    <div className="flex flex-col w-full gap-2">
      <DataTable
        columns={cols}
        data={rows}
        className="border-none rounded-none"
        options={{
          getPaginationRowModel: getPaginationRowModel(),
          rowCount: rowCount,
          enableGlobalFilter: true,
          state: {
            globalFilter: search,
            pagination,
            columnFilters: [
              {
                id: "review-status",
                value: statusFilter,
              },
            ],
          },
        }}
      />
      <div className="flex flex-row gap-2">
        <span>
          Page {pagination.pageIndex + 1} of{" "}
          {Math.max(Math.ceil((rows?.length ?? 0) / rowCount), 1)}
        </span>
        <div className="ml-auto">
          <Button
            variant="outline"
            disabled={pagination.pageIndex <= 0}
            onClick={() =>
              setPagination({
                ...pagination,
                pageIndex: pagination.pageIndex - 1,
              })
            }
          >
            Previous Page
          </Button>
          <Button
            variant="outline"
            disabled={
              (pagination.pageIndex + 1) * rowCount >= (rows?.length ?? 0)
            }
            onClick={() =>
              setPagination({
                ...pagination,
                pageIndex: pagination.pageIndex + 1,
              })
            }
          >
            Next Page
          </Button>
        </div>
      </div>
    </div>
  );
}
