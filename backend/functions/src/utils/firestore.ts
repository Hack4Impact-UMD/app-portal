import type { FirestoreCollection } from "@app-portal/shared/constants";
import type {
  ApplicationInterviewData,
  ApplicationReviewData,
  AppReviewAssignment,
  DecisionConfirmation,
  GradingJobDataInternal,
  InternalApplicationStatus,
  InterviewAssignment,
  RoleReviewRubric,
} from "@app-portal/shared/types";
import { db } from "@backend/src/index";
import type { ApplicationForm } from "@backend/src/models/appForm";
import type { ApplicationResponse } from "@backend/src/models/appResponse";
import type { GradingJobPublic } from "@backend/src/models/autograder";
import type { OutboxEmail } from "@backend/src/models/emailOutbox";
import type { UserProfile } from "@backend/src/models/user";
import type { CollectionReference } from "firebase-admin/firestore";

type ServerCollectionData = {
  [FirestoreCollection.Users]: UserProfile;
  [FirestoreCollection.ApplicationForms]: ApplicationForm;
  [FirestoreCollection.ApplicationResponses]: ApplicationResponse;
  [FirestoreCollection.ApplicationStatus]: InternalApplicationStatus;
  [FirestoreCollection.DecisionStatus]: DecisionConfirmation;
  [FirestoreCollection.Rubrics]: RoleReviewRubric;
  [FirestoreCollection.InterviewRubrics]: RoleReviewRubric;
  [FirestoreCollection.ReviewData]: ApplicationReviewData;
  [FirestoreCollection.InterviewData]: ApplicationInterviewData;
  [FirestoreCollection.ReviewAssignments]: AppReviewAssignment;
  [FirestoreCollection.InterviewAssignments]: InterviewAssignment;
  [FirestoreCollection.GradingJobsPublic]: GradingJobPublic;
  [FirestoreCollection.GradingJobsInternal]: GradingJobDataInternal;
  [FirestoreCollection.EmailOutbox]: OutboxEmail;
};

export function appCollection<C extends keyof ServerCollectionData>(name: C) {
  return db.collection(name) as CollectionReference<ServerCollectionData[C]>;
}
