import { Alert, AlertDescription } from "@/components/ui/alert";

export function FormMessage({ error, message }: { error?: string | null; message?: string | null }) {
  if (error) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }
  if (message) {
    return (
      <Alert role="status">
        <AlertDescription>{message}</AlertDescription>
      </Alert>
    );
  }
  return null;
}
