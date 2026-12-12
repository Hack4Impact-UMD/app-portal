import { ApplicantRole } from "@app-portal/shared/constants";
import { displayApplicantRoleNameNoEmoji } from "@app-portal/shared/utils";
import {
  ContactLink,
  EmailLayout,
  link,
  STATUS_URL,
  StatusButton,
  text,
} from "@backend/src/emails/_components/EmailLayout";
import { Link, Section, Text } from "@react-email/components";

export type SubmissionConfirmationProps = {
  firstName: string;
  semester: string;
  roles: ApplicantRole[];
  submittedAt: Date;
};

export function SubmissionConfirmation({
  firstName,
  semester,
  roles,
  submittedAt,
}: SubmissionConfirmationProps) {
  const format = (timeZone: string) =>
    submittedAt.toLocaleString("en-US", {
      timeZone,
      dateStyle: "long",
      timeStyle: "short",
    });
  const submitted = `${format("America/New_York")} ET (${submittedAt.toLocaleString("en-US", { timeZone: "UTC" })} UTC)`;

  return (
    <EmailLayout
      preview={`We received your Hack4Impact-UMD ${semester} application`}
      heading="Application received"
    >
      <Text style={text}>Hi {firstName},</Text>
      <Text style={text}>
        Thanks for applying to Hack4Impact-UMD for {semester}! This email
        confirms that your application was submitted successfully on {submitted}
        .
      </Text>
      {roles.length > 0 && (
        <Section>
          <Text style={{ ...text, marginBottom: 4 }}>
            Roles you applied for:
          </Text>
          {roles.map((role) => (
            <Text key={role} style={listItem}>
              • {displayApplicantRoleNameNoEmoji(role)}
            </Text>
          ))}
        </Section>
      )}
      <Text style={text}>
        Our team will review your application and reach out with next steps. You
        can check your application status at any time in the{" "}
        <Link href={STATUS_URL} style={link}>
          application portal
        </Link>
        . If you have any questions about your application please reach out to{" "}
        <ContactLink />.
      </Text>
      <StatusButton />
    </EmailLayout>
  );
}

const listItem = { ...text, margin: "0 0 0 12px" };

SubmissionConfirmation.PreviewProps = {
  firstName: "Ada",
  semester: "Spring 2027",
  roles: [ApplicantRole.Engineer, ApplicantRole.TechLead],
  submittedAt: new Date("2026-12-01T15:00:00Z"),
} satisfies SubmissionConfirmationProps;

export default SubmissionConfirmation;
