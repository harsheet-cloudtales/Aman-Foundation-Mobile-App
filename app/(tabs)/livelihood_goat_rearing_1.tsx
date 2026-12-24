import { ProgramsIndexScreen } from "@/components/livelihood/ProgramsIndexScreen";

export default function NonFarmProgramsRoute() {
  return (
    <ProgramsIndexScreen
      category="NON_FARM"
      title="Non-Farm Programs"
      description="Livestock and allied activities: goat rearing, fish farming, poultry, and more. A program can now bundle several activities."
      addLabel="Add Program"
    />
  );
}
