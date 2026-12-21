import { ArrowLeftIcon, CalendarClockIcon, EyeIcon } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import {
  DecisionLetterPreviews,
  FormSectionsPreview,
} from "@/components/form/FormPreview";
import Loading from "@/components/Loading";
import { useApplicationForm } from "@/hooks/useApplicationForm";
import { displayRelativeTime } from "@/utils/display";
import { isPrivateForm } from "@/utils/form";

const dueDateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "full",
  timeStyle: "short",
});

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-xs font-medium text-darkgray bg-lightgray rounded-full px-2 py-0.5">
      {children}
    </span>
  );
}

export default function FormPreviewPage() {
  const { formId } = useParams<{ formId: string }>();
  const { data: form, isPending, error } = useApplicationForm(formId, false);

  if (isPending) return <Loading />;
  if (error)
    return (
      <div className="w-full p-8 text-center">
        <h2 className="text-xl font-bold text-red-600 mb-2">
          Failed to load form
        </h2>
        <p className="text-gray-600">{error.message}</p>
      </div>
    );

  const dueDate = form.dueDate.toDate();
  const isPastDue = dueDate.getTime() < Date.now();

  return (
    <div className="w-full grow px-4 py-8 flex flex-col items-center bg-lightgray">
      <div className="max-w-3xl w-full flex flex-col gap-6">
        <header className="flex flex-col gap-3">
          <Link
            to="/admin"
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-black w-fit"
          >
            <ArrowLeftIcon className="size-4" /> Back to forms
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-bold text-black">{form.semester}</h1>
            {form.isActive && !isPastDue ? (
              <span className="text-xs font-medium text-darkblue bg-lightblue rounded-full px-2 py-0.5">
                Accepting applications
              </span>
            ) : (
              <Badge>{form.isActive ? "Past due" : "Closed"}</Badge>
            )}
            {isPrivateForm(form) && <Badge>Private</Badge>}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <CalendarClockIcon className="size-4" />
              {isPastDue ? "Was due" : "Due"} {dueDateFormat.format(dueDate)} (
              {displayRelativeTime(dueDate)})
            </span>
            <span className="font-mono text-xs">{form.id}</span>
          </div>
          <div className="flex items-center gap-2 text-sm bg-lightblue text-darkblue rounded-md px-3 py-2">
            <EyeIcon className="size-4 shrink-0" />
            This is a read-only preview of the form as applicants would see it.
            All sections are shown, including decision letters.
          </div>
        </header>

        <section className="flex flex-col gap-4">
          <FormSectionsPreview form={form} showSectionMeta />
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-xl font-semibold text-black">Decision letters</h2>
          <DecisionLetterPreviews form={form} />
        </section>
      </div>
    </div>
  );
}
