import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import { useReopenApplication } from "@/hooks/useApplicationResponses";

type ReopenApplicationDialogProps = {
  target: { responseId: string; applicantName: string } | null;
  onClose: () => void;
};

export function ReopenApplicationDialog({
  target,
  onClose,
}: ReopenApplicationDialogProps) {
  const reopenMutation = useReopenApplication();

  return (
    <AlertDialog
      open={target !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Re-open application?</AlertDialogTitle>
          <AlertDialogDescription>
            {target?.applicantName}&apos;s application will return to
            in-progress so they can edit and resubmit it. All review and
            interview assignments, scores and statuses for this application will
            be permanently deleted, for every role they applied to. This cannot
            be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants({ variant: "destructive" })}
            onClick={() =>
              target &&
              reopenMutation.mutate({
                applicationResponseId: target.responseId,
              })
            }
          >
            Re-open
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
