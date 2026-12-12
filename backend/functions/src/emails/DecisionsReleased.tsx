import {
  ContactLink,
  EmailLayout,
  link,
  STATUS_URL,
  StatusButton,
  text,
} from "@backend/src/emails/_components/EmailLayout";
import { Link, Text } from "@react-email/components";

export type DecisionsReleasedProps = {
  firstName: string;
  semester: string;
};

export function DecisionsReleased({
  firstName,
  semester,
}: DecisionsReleasedProps) {
  return (
    <EmailLayout
      preview={`Your Hack4Impact-UMD ${semester} application decision is available`}
      heading="Your decision is available"
    >
      <Text style={text}>Hi {firstName},</Text>
      <Text style={text}>
        Thank you for applying to Hack4Impact-UMD for {semester}. Decisions have
        been released, and you can now view yours in the{" "}
        <Link href={STATUS_URL} style={link}>
          application portal
        </Link>
        .
      </Text>
      <StatusButton />
      <Text style={text}>
        If you have any questions, please reach out to <ContactLink />.
      </Text>
    </EmailLayout>
  );
}

DecisionsReleased.PreviewProps = {
  firstName: "Ada",
  semester: "Spring 2027",
} satisfies DecisionsReleasedProps;

export default DecisionsReleased;
