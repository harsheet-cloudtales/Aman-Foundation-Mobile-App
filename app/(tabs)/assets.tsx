import DirectoryScreen from "@/components/records/DirectoryScreen";

interface Asset {
  id: string;
  assetCode?: string | null;
  name: string;
  category?: string | null;
  status?: string | null;
  serialNumber?: string | null;
  location?: string | null;
  assignedTo?: { name?: string | null } | null;
  currentAssignment?: { user?: { name?: string | null } | null; assignedTo?: { name?: string | null } | null } | null;
}

export default function AssetsScreen() {
  return (
    <DirectoryScreen<Asset>
      title="Assets"
      subtitle="Asset inventory, assignment and return tracking"
      endpoint="/api/assets"
      routePrefix="/asset"
      emptyTitle="No assets found"
      emptyMessage="Assets assigned to you or your team will appear here."
      searchPlaceholder="Search asset ID, name, category or serial number"
      icon="inventory-2"
      searchText={(asset) => `${asset.assetCode || ""} ${asset.name} ${asset.category || ""} ${asset.serialNumber || ""} ${asset.location || ""}`}
      toCard={(asset) => ({
        title: asset.name,
        subtitle: [asset.assetCode, asset.category, asset.serialNumber].filter(Boolean).join(" · ") || "Asset",
        meta: [asset.location || "", asset.currentAssignment?.user?.name || asset.currentAssignment?.assignedTo?.name || asset.assignedTo?.name || ""],
        badge: asset.status || undefined,
      })}
    />
  );
}
