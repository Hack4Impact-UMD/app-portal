import { ApplicantRole } from "@app-portal/shared/constants";
import { displayApplicantRoleName } from "@app-portal/shared/utils";
import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";

import { QualifiedApplicationsTable } from "@/components/dor/QualifiedDashboard";
import { useRows } from "@/components/dor/QualifiedDashboard/useRows";
import Spinner from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import useSearch from "@/hooks/useSearch";
import { applicantRoleColor, applicantRoleDarkColor } from "@/utils/display";

export default function QualifiedApplicationsDashboard() {
  const { formId } = useParams<{ formId: string }>();
  const [roleFilter, setRoleFilter] = useState<"all" | ApplicantRole>("all");
  const { search } = useSearch();

  const { data: rows, isPending, error } = useRows(formId);

  const applicationsByRole = useMemo(() => {
    const freqs: Map<ApplicantRole, number> = new Map();
    rows?.forEach((row) => {
      freqs.set(row.role, (freqs.get(row.role) ?? 0) + 1);
    });
    return freqs;
  }, [rows]);

  // Use the same order as SuperReviewerApplicationsDashboard
  const roleOrder = Object.values(ApplicantRole);

  if (!formId) return <p>No formId found! The url is probably malformed.</p>;
  if (error) return <p>Something went wrong: {error.message}</p>;
  if (isPending || !rows)
    return (
      <div className="flex items-center justify-center p-4 w-full h-full">
        <Spinner />
      </div>
    );

  return (
    <div>
      <div className="overflow-x-scroll flex flex-row gap-2 items-center min-h-28 justify-stretch mt-4 no-scrollbar">
        <Button
          className={`h-28 min-w-40 text-white p-4 flex flex-col items-start 
					${roleFilter === "all" ? "bg-[#4A280D] hover:bg-[#4A280D]/90 text-[#F1D5C4]" : "bg-[#F1D5C4] hover:bg-[#F1D5C4]/90 text-[#4A280D]"}`}
          onClick={() => setRoleFilter("all")}
        >
          <span className="text-3xl">{rows.length}</span>
          <span className="mt-auto">Total Applications</span>
        </Button>
        {roleOrder.map((role) => {
          const dark = applicantRoleDarkColor(role) ?? "#000000";
          const light = applicantRoleColor(role) ?? "#FFFFFF";
          const active = roleFilter === role;

          return (
            <Button
              className={`h-28 min-w-40 p-4 flex flex-col items-start`}
              style={{
                backgroundColor: active ? dark : light,
                color: active ? light : dark,
              }}
              onClick={() => setRoleFilter(role)}
              key={role}
            >
              <span className="text-3xl">
                {applicationsByRole.get(role) ?? 0}
              </span>
              <span className="mt-auto">{displayApplicantRoleName(role)}</span>
            </Button>
          );
        })}
      </div>
      <QualifiedApplicationsTable
        formId={formId}
        search={search}
        roleFilter={roleFilter}
      />
    </div>
  );
}
