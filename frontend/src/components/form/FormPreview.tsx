import { Fragment } from "react";

import FormMarkdown from "@/components/form/FormMarkdown";
import Section from "@/components/form/Section";
import ApplicantRolePill from "@/components/role-pill/RolePill";
import type { ApplicationForm } from "@/types/types";

const decisionLetterVariants = ["accepted", "waitlist"] as const;
const noop = () => {};
const capitalize = (str: string) =>
  str.substring(0, 1).toUpperCase() + str.substring(1);

function PreviewCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white p-4 rounded-md shadow-sm border">
      <h1 className="text-lg font-bold mb-2">{title}</h1>
      {children}
    </div>
  );
}

export function DecisionLetterPreviews({ form }: { form: ApplicationForm }) {
  return (
    <>
      {decisionLetterVariants.map((variant) => (
        <Fragment key={variant}>
          <PreviewCard title={`Team ${capitalize(variant)} Letter`}>
            <FormMarkdown>
              {form.decisionLetter?.[variant].team ?? "N/A"}
            </FormMarkdown>
          </PreviewCard>
          <PreviewCard title={`Bootcamp ${capitalize(variant)} Letter`}>
            <FormMarkdown>
              {form.decisionLetter?.[variant].bootcamp ?? "N/A"}
            </FormMarkdown>
          </PreviewCard>
        </Fragment>
      ))}
      <PreviewCard title="Denied Letter">
        <FormMarkdown>{form.decisionLetter?.denied ?? "N/A"}</FormMarkdown>
      </PreviewCard>
    </>
  );
}

export function FormSectionsPreview({
  form,
  showSectionMeta = false,
}: {
  form: ApplicationForm;
  showSectionMeta?: boolean;
}) {
  return (
    <>
      <div className="bg-white p-4 rounded-md shadow-sm border">
        <h2 className="text-2xl font-bold mb-2">{form.semester}</h2>
        <FormMarkdown className="text-gray-600 mb-4">
          {form.description}
        </FormMarkdown>
      </div>
      {form.sections.map((section) => (
        <div
          key={section.sectionId}
          className="bg-white p-4 rounded-md shadow-sm border"
        >
          {showSectionMeta &&
            (section.forRoles?.length || section.hideFromReviewers) && (
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground pb-2 mb-2 border-b">
                {section.forRoles && section.forRoles.length > 0 && (
                  <>
                    <span>Only shown to applicants for</span>
                    {section.forRoles.map((role) => (
                      <ApplicantRolePill
                        key={role}
                        role={role}
                        className="text-xs py-0.5"
                      />
                    ))}
                  </>
                )}
                {section.hideFromReviewers && (
                  <span className="text-xs font-medium text-darkgray bg-lightgray rounded-full px-2 py-0.5">
                    Hidden from reviewers
                  </span>
                )}
              </div>
            )}
          <Section
            section={section}
            responses={[]}
            responseId="preview"
            disabled={true}
            onChangeResponse={noop}
            disabledRoles={form.disabledRoles ?? []}
          />
        </div>
      ))}
    </>
  );
}
