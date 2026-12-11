import { createFileRoute } from "@tanstack/react-router";
import { LatchGate } from "@/components/latch-gate";

export const Route = createFileRoute("/")({
  component: LatchGate,
});
