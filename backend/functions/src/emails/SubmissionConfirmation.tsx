import { ApplicantRole } from "@app-portal/shared/constants";
import { displayApplicantRoleNameNoEmoji } from "@app-portal/shared/utils";
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";

const PORTAL_URL = "https://apply.umd.hack4impact.org";
const STATUS_URL = `${PORTAL_URL}/apply/status`;
const MAIL_URL = `mailto:umd@hack4impact.org`;
const LOGO_URL = `${PORTAL_URL}/h4i_umd_logo.png`;

const colors = {
  blue: "#317fd0",
  lightgray: "#f1f1f1",
  darkgray: "#636363",
  black: "#202020",
  fg: "#565656",
  border: "#ebebeb",
  primaryForeground: "#fafafa",
};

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
    <Html lang="en">
      <Head />
      <Preview>We received your Hack4Impact-UMD {semester} application</Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={{ marginBottom: "24px" }}>
            <Link href={PORTAL_URL}>
              <Img
                src={LOGO_URL}
                width="200"
                height="27"
                alt="Hack4Impact-UMD"
              />
            </Link>
          </Section>
          <Heading style={heading}>Application received</Heading>
          <Text style={text}>Hi {firstName},</Text>
          <Text style={text}>
            Thanks for applying to Hack4Impact-UMD for {semester}! This email
            confirms that your application was submitted successfully on{" "}
            {submitted}.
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
            Our team will review your application and reach out with next steps.
            You can check your application status at any time in the{" "}
            <Link href={STATUS_URL} style={link}>
              application portal
            </Link>
            . If you have any questions about your application please reach out
            to{" "}
            <Link href={MAIL_URL} style={link}>
              umd@hack4impact.org
            </Link>
            .
          </Text>
          <Section style={{ textAlign: "center", margin: "24px 0" }}>
            <Button href={STATUS_URL} style={button}>
              View application status
            </Button>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const body = {
  backgroundColor: colors.lightgray,
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
};
const container = {
  backgroundColor: "#ffffff",
  margin: "40px auto",
  padding: "32px",
  maxWidth: "560px",
  borderRadius: "10px",
  border: `1px solid ${colors.border}`,
};
const heading = {
  fontSize: "24px",
  fontWeight: 700,
  color: colors.black,
  margin: "0 0 16px",
};
const text = { fontSize: "16px", lineHeight: "24px", color: colors.fg };
const listItem = { ...text, margin: "0 0 0 12px" };
const link = { color: colors.blue, textDecoration: "underline" };
const button = {
  backgroundColor: colors.blue,
  color: colors.primaryForeground,
  fontSize: "16px",
  fontWeight: 500,
  borderRadius: "8px",
  padding: "10px 20px",
  textDecoration: "none",
};

SubmissionConfirmation.PreviewProps = {
  firstName: "Ada",
  semester: "Spring 2027",
  roles: [ApplicantRole.Engineer, ApplicantRole.TechLead],
  submittedAt: new Date("2026-12-01T15:00:00Z"),
} satisfies SubmissionConfirmationProps;

export default SubmissionConfirmation;
