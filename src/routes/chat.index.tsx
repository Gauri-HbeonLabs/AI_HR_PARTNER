import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/chat/")({
  component: () => (
    <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
      Loading conversation…
    </div>
  ),
});
