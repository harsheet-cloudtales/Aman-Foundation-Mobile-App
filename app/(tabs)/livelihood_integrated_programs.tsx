import { ProgramsIndexScreen } from "@/components/livelihood/ProgramsIndexScreen";

export default function IntegratedProgramsRoute() {
  return (
    <ProgramsIndexScreen
      category="MIXED"
      title="Integrated Programs"
      description="Programs that combine Farm and Non-Farm activities, such as sugarcane cultivation together with goat rearing, so one household can be enrolled in multiple livelihood components at once."
      addLabel="Add Integrated Program"
    />
  );
}
