import DirectoryScreen from "@/components/records/DirectoryScreen";

interface ProgramEvent {
  id: string;
  title: string;
  description?: string | null;
  date?: string | null;
  location?: string | null;
  status?: string | null;
  program?: { title?: string | null; name?: string | null } | null;
}

export default function PtaEventsScreen() {
  return (
    <DirectoryScreen<ProgramEvent>
      title="PTA & Program Events"
      subtitle="Upcoming and completed education program events"
      endpoint="/api/events"
      routePrefix="/pta-event"
      emptyTitle="No events found"
      emptyMessage="Program events will appear here once scheduled."
      searchPlaceholder="Search event, program or location"
      icon="event-note"
      searchText={(event) => `${event.title} ${event.program?.title || event.program?.name || ""} ${event.location || ""}`}
      toCard={(event) => ({
        title: event.title,
        subtitle: [event.program?.title || event.program?.name, event.location].filter(Boolean).join(" · ") || event.description || "Program event",
        meta: [event.date ? new Date(event.date).toLocaleDateString("en-IN") : ""],
        badge: event.status || undefined,
      })}
    />
  );
}
