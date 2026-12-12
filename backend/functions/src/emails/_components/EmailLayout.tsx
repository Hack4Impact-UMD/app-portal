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
} from "@react-email/components";
import type { ReactNode } from "react";

export const PORTAL_URL = "https://apply.umd.hack4impact.org";
export const STATUS_URL = `${PORTAL_URL}/apply/status`;
export const CONTACT_EMAIL = "umd@hack4impact.org";
// PNG rather than SVG: Gmail and Outlook don't render SVG images.
const LOGO_URL = `${PORTAL_URL}/h4i_umd_logo.png`;

// Mirrors the frontend theme tokens in frontend/src/index.css.
const colors = {
  blue: "#317fd0",
  lightgray: "#f1f1f1",
  black: "#202020",
  fg: "#565656",
  border: "#ebebeb",
  primaryForeground: "#fafafa",
};

export const text = { fontSize: "16px", lineHeight: "24px", color: colors.fg };
export const link = { color: colors.blue, textDecoration: "underline" };

export function EmailLayout({
  preview,
  heading,
  children,
}: {
  preview: string;
  heading: string;
  children: ReactNode;
}) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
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
          <Heading style={headingStyle}>{heading}</Heading>
          {children}
        </Container>
      </Body>
    </Html>
  );
}

export function StatusButton() {
  return (
    <Section style={{ textAlign: "center", margin: "24px 0" }}>
      <Button href={STATUS_URL} style={button}>
        View application status
      </Button>
    </Section>
  );
}

export function ContactLink() {
  return (
    <Link href={`mailto:${CONTACT_EMAIL}`} style={link}>
      {CONTACT_EMAIL}
    </Link>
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
const headingStyle = {
  fontSize: "24px",
  fontWeight: 700,
  color: colors.black,
  margin: "0 0 16px",
};
const button = {
  backgroundColor: colors.blue,
  color: colors.primaryForeground,
  fontSize: "16px",
  fontWeight: 500,
  borderRadius: "8px",
  padding: "10px 20px",
  textDecoration: "none",
};
