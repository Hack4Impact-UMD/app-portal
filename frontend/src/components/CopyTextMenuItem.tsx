import { throwErrorToast } from "@/components/toasts/ErrorToast";
import { throwSuccessToast } from "@/components/toasts/SuccessToast";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

type CopyTextMenuItemProps = {
  text: string;
  label: string;
  successMessage: string;
};

export function CopyTextMenuItem({
  text,
  label,
  successMessage,
}: CopyTextMenuItemProps) {
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      throwSuccessToast(successMessage);
    } catch (err) {
      console.error(`Failed to copy ${text}: `, err);
      throwErrorToast(`Failed to copy: ${text}`);
    }
  };

  return (
    <DropdownMenuItem className="cursor-pointer" onClick={handleCopy}>
      {label}
    </DropdownMenuItem>
  );
}
