import { ProgramsIndexScreen } from "@/components/livelihood/ProgramsIndexScreen";

export default function FarmProgramsRoute() {
  return (
    <ProgramsIndexScreen
      category="FARM"
      title="Farm Programs"
      description="Cultivation-based initiatives: sugarcane, maize, rice, and other crop programs. A program can now bundle several activities."
      addLabel="Add Program"
    />
  );
}
