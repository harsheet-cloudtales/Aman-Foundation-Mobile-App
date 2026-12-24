import {
  EDU,
  EDU_SHADOW,
  EDU_SHADOW_LG,
} from "@/components/education/educationTheme";
import { Avatar } from "@/components/ui/Avatar";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebSelectField } from "@/components/ui/FormFields";
import { ErrorNotice, LoadingState, StackScreen } from "@/components/ui/kit";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { WebModal } from "@/components/ui/WebModal";
import { errorMessage } from "@/lib/format";
import {
  BENEFICIARY_DOCUMENT_SECTIONS,
  DOCUMENT_SUPPORT_TYPES,
  getDocumentAlerts,
} from "@/lib/beneficiaryDocuments";
import { resolveMediaUrl } from "@/lib/media";
import { computeCapacityScore } from "@/lib/participants/capacityDictionaries";
import {
  calculateAge,
  detailDate,
  getProfileAddress,
  getProfileAnnualIncome,
  getProfileDescription,
  PROFILE_PLACEHOLDER,
} from "@/lib/participants/detail";
import {
  formatPriorityBreakdown,
  summarizeSolutionPlans,
} from "@/lib/participants/solutionPlanStatus";
import {
  BENEFICIARY_TABS,
  DEFAULT_BENEFICIARY_TAB,
  labelFromSlug,
  slugFromLabel,
} from "@/lib/participants/tabs";
import {
  participantsApi,
  type ApiEnvelope,
  type LivelihoodProgramSummary,
} from "@/lib/services/participants";
import { useAuth } from "@/lib/useAuth";
import { isAdminRole } from "@/lib/roles";
import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import {
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ParticipantEditModal } from "./detail/ParticipantEditModal";
import {
  ParticipantResilienceCard,
  type CapacitySelection,
  type CapacityType,
} from "./detail/ParticipantResilienceCard";

type ToastTone = "success" | "error" | "info";
type EditInitialTab = "Personal" | "IDBank" | "Family" | "Livestock" | "Programs";

interface ParticipantSubresources {
  income: any[];
  resilienceSurveys: any[];
  adaptiveSurveys: any[];
  absorptiveSurveys: any[];
  transformativeSurveys: any[];
  vulnerabilitySurveys: any[];
  solutionPlans: any[];
}

function createEmptySubresources(): ParticipantSubresources {
  return {
    income: [],
    resilienceSurveys: [],
    adaptiveSurveys: [],
    absorptiveSurveys: [],
    transformativeSurveys: [],
    vulnerabilitySurveys: [],
    solutionPlans: [],
  };
}

function emptySelection(): CapacitySelection {
  return { adaptive: null, absorptive: null, transformative: null };
}

function resolveSurvey(list: any[], selectedId: string | null) {
  return (
    (selectedId && list.find((survey) => survey.id === selectedId)) ||
    list[0] ||
    null
  );
}

export default function ParticipantDetailScreen() {
  const params = useLocalSearchParams<{
    id: string;
    tab?: string | string[];
  }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const requestedTabParam = Array.isArray(params.tab)
    ? params.tab[0]
    : params.tab;
  const router = useRouter();

  const { user, isLoading: authLoading, can } = useAuth();
  const permissionsReady =
    Boolean(user?.permissions) || (!authLoading && Boolean(user));
  const canWrite = permissionsReady && can("participants", "WRITE");
  const canBrowseDirectory = permissionsReady && can("participants", "READ");
  const canDeleteRecords = isAdminRole(user?.roleName);

  const [beneficiary, setBeneficiary] = useState<Record<string, any> | null>(
    null,
  );
  const [subresources, setSubresources] = useState<ParticipantSubresources>(
    createEmptySubresources,
  );
  const [livelihoodPrograms, setLivelihoodPrograms] = useState<
    LivelihoodProgramSummary[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [calcSelection, setCalcSelection] =
    useState<CapacitySelection>(emptySelection);
  const [calculatingResilience, setCalculatingResilience] = useState(false);

  const [missingDocsOpen, setMissingDocsOpen] = useState(false);
  const [supportDocsOpen, setSupportDocsOpen] = useState(false);

  const [showEditModal, setShowEditModal] = useState(false);
  const [editInitialTab, setEditInitialTab] =
    useState<EditInitialTab>("Personal");
  const [showMigrateConfirm, setShowMigrateConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showPhotoSource, setShowPhotoSource] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  const [toast, setToast] = useState<{
    message: string;
    tone: ToastTone;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadRequestRef = useRef(0);

  const initialSlug =
    requestedTabParam &&
    BENEFICIARY_TABS.some((tab) => tab.slug === requestedTabParam)
      ? requestedTabParam
      : slugFromLabel(DEFAULT_BENEFICIARY_TAB) || "program-history";
  const [activeTabSlug, setActiveTabSlug] = useState(initialSlug);

  const notify = useCallback(
    (message: string, tone: ToastTone = "info") => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast({ message, tone });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 3500);
    },
    [],
  );

  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (
      requestedTabParam &&
      BENEFICIARY_TABS.some((tab) => tab.slug === requestedTabParam)
    ) {
      setActiveTabSlug(requestedTabParam);
    }
  }, [requestedTabParam]);

  useEffect(() => {
    setBeneficiary(null);
    setSubresources(createEmptySubresources());
    setLivelihoodPrograms([]);
    setCalcSelection(emptySelection());
    setMissingDocsOpen(false);
    setSupportDocsOpen(false);
    setLightboxPhoto(null);
    setError(null);
    setLoading(true);
  }, [id]);

  const load = useCallback(
    async (silent = false) => {
      if (!id) {
        setLoading(false);
        setError("Participant not found.");
        return;
      }

      const requestId = loadRequestRef.current + 1;
      loadRequestRef.current = requestId;
      if (!silent) setLoading(true);
      setError(null);

      const fetchList = async (
        request: Promise<ApiEnvelope<any[]>>,
      ): Promise<any[] | null> => {
        try {
          const response = await request;
          return response?.success ? response.data || [] : null;
        } catch {
          return null;
        }
      };

      const fetchPrograms = async (): Promise<
        LivelihoodProgramSummary[] | null
      > => {
        try {
          const response = await participantsApi.programs();
          return response?.success ? response.data?.programs || [] : null;
        } catch {
          return null;
        }
      };

      try {
        const detailResponse = await participantsApi.detail(id);
        if (loadRequestRef.current !== requestId) return;
        if (detailResponse?.success === false || !detailResponse.data) {
          throw new Error(
            detailResponse?.error || "Participant not found.",
          );
        }

        setBeneficiary(detailResponse.data);

        const [
          income,
          resilienceSurveys,
          adaptiveSurveys,
          absorptiveSurveys,
          transformativeSurveys,
          vulnerabilitySurveys,
          solutionPlans,
          programs,
        ] = await Promise.all([
          fetchList(participantsApi.income(id)),
          fetchList(participantsApi.resilienceSurveys(id)),
          fetchList(participantsApi.adaptiveSurveys(id)),
          fetchList(participantsApi.absorptiveSurveys(id)),
          fetchList(participantsApi.transformativeSurveys(id)),
          fetchList(participantsApi.vulnerabilitySurveys(id)),
          fetchList(participantsApi.solutionPlans(id)),
          canBrowseDirectory ? fetchPrograms() : Promise.resolve(null),
        ]);

        if (loadRequestRef.current !== requestId) return;

        setSubresources((previous) => ({
          income: income !== null ? income : previous.income,
          resilienceSurveys:
            resilienceSurveys !== null
              ? resilienceSurveys
              : previous.resilienceSurveys,
          adaptiveSurveys:
            adaptiveSurveys !== null
              ? adaptiveSurveys
              : previous.adaptiveSurveys,
          absorptiveSurveys:
            absorptiveSurveys !== null
              ? absorptiveSurveys
              : previous.absorptiveSurveys,
          transformativeSurveys:
            transformativeSurveys !== null
              ? transformativeSurveys
              : previous.transformativeSurveys,
          vulnerabilitySurveys:
            vulnerabilitySurveys !== null
              ? vulnerabilitySurveys
              : previous.vulnerabilitySurveys,
          solutionPlans:
            solutionPlans !== null
              ? solutionPlans
              : previous.solutionPlans,
        }));

        if (programs !== null) setLivelihoodPrograms(programs);
      } catch (err) {
        if (loadRequestRef.current !== requestId) return;
        setError(errorMessage(err, "Could not load participant."));
      } finally {
        if (loadRequestRef.current === requestId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [id, canBrowseDirectory],
  );

  useFocusEffect(
    useCallback(() => {
      if (!permissionsReady) return;
      void load();
    }, [permissionsReady, load]),
  );

  const handleRefresh = () => {
    setRefreshing(true);
    void load(true);
  };

  const canEditParticipant =
    canBrowseDirectory && canWrite && beneficiary?.editable !== false;

  const documentAlerts = useMemo(
    () => (beneficiary ? getDocumentAlerts(beneficiary) : { missing: [], support: [] }),
    [beneficiary],
  );

  const solutionPlanSummary = useMemo(
    () => summarizeSolutionPlans(subresources.solutionPlans, new Date()),
    [subresources.solutionPlans],
  );

  const visibleTabs = canBrowseDirectory
    ? BENEFICIARY_TABS
    : BENEFICIARY_TABS.filter(
        (tab) => tab.slug !== "id-proofs-bank-details",
      );
  const defaultSlug =
    slugFromLabel(DEFAULT_BENEFICIARY_TAB) || "program-history";
  const resolvedTabSlug = visibleTabs.some(
    (tab) => tab.slug === activeTabSlug,
  )
    ? activeTabSlug
    : defaultSlug;
  const activeTab = labelFromSlug(resolvedTabSlug) || DEFAULT_BENEFICIARY_TAB;

  const switchTab = (slug: string) => {
    setActiveTabSlug(slug);
    try {
      router.setParams({ tab: slug });
    } catch {
      // Local state still switches the section if the route cannot update.
    }
  };

  const openEditModal = (initialTab: EditInitialTab = "Personal") => {
    setEditInitialTab(initialTab);
    setShowEditModal(true);
  };

  const handleSelectionChange = (
    type: CapacityType,
    surveyId: string | null,
  ) => {
    setCalcSelection((previous) => ({ ...previous, [type]: surveyId }));
  };

  const handleCalculateResilience = async () => {
    const adaptive = resolveSurvey(
      subresources.adaptiveSurveys,
      calcSelection.adaptive,
    );
    const absorptive = resolveSurvey(
      subresources.absorptiveSurveys,
      calcSelection.absorptive,
    );
    const transformative = resolveSurvey(
      subresources.transformativeSurveys,
      calcSelection.transformative,
    );

    const adaptivePct = adaptive
      ? computeCapacityScore("adaptive", adaptive.responses)
      : null;
    const absorptivePct = absorptive
      ? computeCapacityScore("absorptive", absorptive.responses)
      : null;
    const transformativePct = transformative
      ? computeCapacityScore("transformative", transformative.responses)
      : null;

    if (
      adaptivePct === null ||
      absorptivePct === null ||
      transformativePct === null
    ) {
      notify(
        "All three capacity surveys (Adaptive, Absorptive, Transformative) are required to calculate the resilience score.",
        "error",
      );
      return;
    }

    const score = Math.round(
      (adaptivePct + absorptivePct + transformativePct) / 3,
    );

    setCalculatingResilience(true);
    try {
      const response = await participantsApi.update(id as string, {
        resilienceScore: score,
      });
      if (response?.success === false) {
        throw new Error(response.error || "Failed to save resilience score");
      }
      notify(`Resilience score calculated and saved as ${score}.`, "success");
      await load(true);
    } catch (err) {
      notify(
        errorMessage(err, "Failed to calculate resilience score."),
        "error",
      );
    } finally {
      setCalculatingResilience(false);
    }
  };

  const handleToggleMigrated = async () => {
    if (!beneficiary) return;
    try {
      const response = await participantsApi.update(id as string, {
        isMigrated: !beneficiary.isMigrated,
      });
      if (response?.success === false) {
        throw new Error(response.error || "Failed to update migration status");
      }
      notify("Migration status updated", "success");
      await load(true);
    } catch (err) {
      notify(
        errorMessage(err, "Failed to update migration status"),
        "error",
      );
    } finally {
      setShowMigrateConfirm(false);
    }
  };

  const handleDeleteParticipant = async () => {
    try {
      const response = await participantsApi.remove(id as string);
      if (response?.success === false) {
        throw new Error(response.error || "Failed to delete participant");
      }
      notify("Participant deleted successfully.", "success");
      setShowDeleteConfirm(false);
      router.replace("/beneficiary_master_profile" as never);
    } catch (err) {
      notify(errorMessage(err, "Failed to delete participant"), "error");
      setShowDeleteConfirm(false);
    }
  };

  const uploadPhoto = async (asset: {
    uri: string;
    fileName?: string | null;
    mimeType?: string | null;
  }) => {
    if (!beneficiary) return;
    setShowPhotoSource(false);
    setUploadingPhoto(true);
    try {
      const body = new FormData();
      body.append("photo", {
        uri: asset.uri,
        name: asset.fileName || `profile-photo-${Date.now()}.jpg`,
        type: asset.mimeType || "image/jpeg",
      } as unknown as Blob);
      const response = await participantsApi.uploadPhoto(
        beneficiary.id,
        body,
      );
      if (response?.success === false) {
        throw new Error(response.error || "Failed to upload photo.");
      }
      notify("Profile photo updated.", "success");
      await load(true);
    } catch (err) {
      notify(errorMessage(err, "Failed to upload photo."), "error");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handlePickPhoto = async (source: "library" | "camera") => {
    const permission =
      source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      notify(
        source === "camera"
          ? "Camera access is needed to take a photo."
          : "Library access is needed to upload a photo.",
        "error",
      );
      return;
    }

    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ["images"],
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.8,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.8,
          });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    await uploadPhoto({
      uri: asset.uri,
      fileName: asset.fileName,
      mimeType: asset.mimeType,
    });
  };

  if (
    authLoading ||
    !permissionsReady ||
    (loading && !beneficiary)
  ) {
    return (
      <StackScreen title="Participant Profile" onBack={() => router.back()}>
        <LoadingState label="Loading participant..." />
      </StackScreen>
    );
  }

  if (!beneficiary) {
    return (
      <StackScreen title="Participant Profile" onBack={() => router.back()}>
        <ErrorNotice
          message={error || "Participant not found."}
          onRetry={() => void load()}
        />
      </StackScreen>
    );
  }

  const profileAddress = getProfileAddress(beneficiary);
  const profileAnnualIncome = getProfileAnnualIncome(beneficiary);
  const backLabel = canBrowseDirectory
    ? "Back to Participants Directory"
    : "Back to Students";
  const goToDirectory = () => {
    if (canBrowseDirectory) {
      router.push("/beneficiary_master_profile" as never);
    } else {
      router.push("/education_students_module" as never);
    }
  };

  const toastOverlay = toast ? (
    <View pointerEvents="none" style={styles.toastWrap}>
      <View style={styles.toast}>
        <MaterialIcons
          name={
            toast.tone === "success"
              ? "check-circle"
              : toast.tone === "error"
                ? "error-outline"
                : "info-outline"
          }
          size={18}
          color={
            toast.tone === "success"
              ? "#7cf8da"
              : toast.tone === "error"
                ? "#ffdad6"
                : "#ffffff"
          }
        />
        <Text style={styles.toastText}>{toast.message}</Text>
      </View>
    </View>
  ) : null;

  const solutionBannerTone =
    solutionPlanSummary.totalOverdue > 0
      ? {
          backgroundColor: "#fff1f2",
          borderColor: "#fecdd3",
          textColor: "#881337",
        }
      : {
          backgroundColor: "#fffbeb",
          borderColor: "#fde68a",
          textColor: "#78350f",
        };

  return (
    <StackScreen
      title="Participant Profile"
      subtitle={beneficiary.name}
      onBack={() => router.back()}
      refreshing={refreshing}
      onRefresh={handleRefresh}
      overlay={toastOverlay}
    >
      <TouchableOpacity
        style={styles.backLink}
        onPress={goToDirectory}
        activeOpacity={0.7}
      >
        <MaterialIcons name="arrow-back" size={16} color={EDU.slate500} />
        <Text style={styles.backLinkText}>{backLabel}</Text>
      </TouchableOpacity>

      {error ? (
        <View style={{ marginBottom: 14 }}>
          <ErrorNotice message={error} onRetry={() => void load()} />
        </View>
      ) : null}

      <View style={styles.pageHeader}>
        <Text style={styles.eyebrow}>
          {canBrowseDirectory ? "Livelihood Management" : "Family Profile"}
        </Text>
        <Text style={styles.pageTitle}>Participant Profile File</Text>

        <View style={styles.actionRow}>
          {canEditParticipant ? (
            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.headerActionButton}
              onPress={() => setShowMigrateConfirm(true)}
            >
              <MaterialIcons
                name={beneficiary.isMigrated ? "undo" : "open-with"}
                size={16}
                color={EDU.onSurface}
              />
              <Text style={styles.headerActionText}>
                {beneficiary.isMigrated ? "Unmark Migrated" : "Mark Migrated"}
              </Text>
            </TouchableOpacity>
          ) : null}

          {canEditParticipant ? (
            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.headerActionButton}
              onPress={() => openEditModal("Personal")}
            >
              <MaterialIcons name="edit" size={16} color={EDU.onSurface} />
              <Text style={styles.headerActionText}>Edit Profile</Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.exportButton}>
            <MaterialIcons name="download" size={16} color="#ffffff" />
            <Text style={styles.exportButtonText}>Export Data</Text>
          </View>

          {canEditParticipant && canDeleteRecords ? (
            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.deleteButton}
              onPress={() => setShowDeleteConfirm(true)}
            >
              <MaterialIcons
                name="delete"
                size={16}
                color={EDU.onErrorContainer}
              />
              <Text style={styles.deleteButtonText}>Delete</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {!canBrowseDirectory ? (
        <View style={styles.restrictedBanner}>
          <MaterialIcons
            name="info-outline"
            size={18}
            color="#075985"
            style={{ marginTop: 1 }}
          />
          <Text style={styles.restrictedText}>
            You are viewing this household through a student you support.
            Editing is disabled and identity/bank details are hidden.
          </Text>
        </View>
      ) : null}

      {solutionPlanSummary.hasIssues ? (
        <View
          style={[
            styles.solutionBanner,
            {
              backgroundColor: solutionBannerTone.backgroundColor,
              borderColor: solutionBannerTone.borderColor,
            },
          ]}
        >
          <View style={styles.solutionBannerBody}>
            <MaterialIcons
              name="warning-amber"
              size={20}
              color={solutionBannerTone.textColor}
              style={{ marginTop: 1 }}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={[
                  styles.solutionBannerTitle,
                  { color: solutionBannerTone.textColor },
                ]}
              >
                Solution Plan needs attention
              </Text>
              <Text
                style={[
                  styles.solutionBannerText,
                  { color: solutionBannerTone.textColor },
                ]}
              >
                {solutionPlanSummary.totalPending} pending activit
                {solutionPlanSummary.totalPending === 1 ? "y" : "ies"}
                {solutionPlanSummary.totalOverdue > 0
                  ? `, including ${solutionPlanSummary.totalOverdue} with timeline exceeded`
                  : ""}{" "}
                —{" "}
                {formatPriorityBreakdown(
                  solutionPlanSummary.priorityBreakdown,
                )}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            activeOpacity={0.75}
            style={styles.solutionBannerButton}
            onPress={() => switchTab("solution-board-planning")}
          >
            <Text
              style={[
                styles.solutionBannerButtonText,
                { color: solutionBannerTone.textColor },
              ]}
            >
              View Solution Board
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Profile hero */}
      <View style={styles.heroCard}>
        <View style={styles.heroBlob} pointerEvents="none" />

        <View style={styles.heroTop}>
          <View style={styles.avatarWrap}>
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={!beneficiary.photoUrl}
              onPress={() => {
                const resolved = resolveMediaUrl(beneficiary.photoUrl);
                if (resolved) setLightboxPhoto(resolved);
              }}
              accessibilityLabel="Participant photo"
            >
              <Avatar
                src={beneficiary.photoUrl}
                name={beneficiary.name}
                size={88}
                backgroundColor="rgba(0,104,87,0.1)"
                color={EDU.primary}
                fontSize={28}
              />
            </TouchableOpacity>
            {canEditParticipant ? (
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={uploadingPhoto}
                style={styles.cameraButton}
                onPress={() => setShowPhotoSource(true)}
                accessibilityLabel={
                  beneficiary.photoUrl
                    ? "Replace profile photo"
                    : "Add profile photo"
                }
              >
                {uploadingPhoto ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <MaterialIcons
                    name="photo-camera"
                    size={16}
                    color="#ffffff"
                  />
                )}
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroName}>{beneficiary.name}</Text>
            <View style={styles.heroBadges}>
              <View style={styles.activeBadge}>
                <Text style={styles.activeBadgeText}>Active Participant</Text>
              </View>
              {beneficiary.isMigrated ? (
                <View style={styles.migratedBadge}>
                  <Text style={styles.migratedBadgeText}>Migrated</Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        <Text style={styles.heroDescription}>
          {getProfileDescription(beneficiary)}
        </Text>

        <View style={styles.heroDivider} />

        <View style={styles.profileGrid}>
          <ProfileField label="Location" value={profileAddress} full />
          {beneficiary.landmark ? (
            <ProfileField
              label="Nearby Landmark"
              value={beneficiary.landmark}
              full
            />
          ) : null}
          <ProfileField
            label="Mobile Number"
            value={beneficiary.mobNumber || "N/A"}
          />
          <ProfileField
            label="DOB / Age"
            value={`${detailDate(beneficiary.dob)} (${calculateAge(beneficiary.dob)})`}
          />
          <ProfileField
            label="Caste / Religion"
            value={`${beneficiary.caste || "General"} / ${beneficiary.religion || "N/A"}`}
            full
          />
          <ProfileField
            label="Enrollment ID"
            value={beneficiary.enrolmentId || "N/A"}
            mono
          />
          <ProfileField
            label="Household Size"
            value={`${beneficiary.householdSize ?? "N/A"} Members`}
          />
          <ProfileField
            label="Socio-Economic Tier"
            value={beneficiary.tier || "N/A"}
          />
          <ProfileField
            label="Emergency Contact"
            value={beneficiary.emergencyContact || "N/A"}
          />
          <ProfileField
            label="Primary Income Category"
            value={beneficiary.primaryIncomeType || "N/A"}
            full
          />
          <ProfileField
            label="Annual Income"
            value={
              profileAnnualIncome
                ? `₹${Number(profileAnnualIncome).toLocaleString("en-IN")}`
                : "N/A"
            }
          />
          <ProfileField
            label="Monthly Income"
            value={
              beneficiary.monthlyIncome
                ? `₹${Number(beneficiary.monthlyIncome).toLocaleString("en-IN")}`
                : "N/A"
            }
          />
        </View>

        {canBrowseDirectory &&
        (documentAlerts.missing.length > 0 ||
          documentAlerts.support.length > 0) ? (
          <View style={styles.alertsWrap}>
            {documentAlerts.missing.length > 0 ? (
              <View style={[styles.alertBox, styles.missingAlertBox]}>
                <View style={styles.alertHeader}>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => setMissingDocsOpen((open) => !open)}
                    style={styles.alertToggle}
                  >
                    <MaterialIcons
                      name="report"
                      size={18}
                      color={EDU.error}
                    />
                    <Text style={styles.missingAlertTitle}>
                      Missing documents
                    </Text>
                    <View style={styles.missingCount}>
                      <Text style={styles.missingCountText}>
                        {documentAlerts.missing.length}
                      </Text>
                    </View>
                    <MaterialIcons
                      name={missingDocsOpen ? "expand-less" : "expand-more"}
                      size={20}
                      color={EDU.error}
                    />
                  </TouchableOpacity>
                  {canEditParticipant ? (
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() => openEditModal("IDBank")}
                    >
                      <Text style={styles.alertLinkText}>Add details</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                {missingDocsOpen ? (
                  <View style={styles.alertBody}>
                    {BENEFICIARY_DOCUMENT_SECTIONS.map((section: any) => {
                      const sectionMissing = documentAlerts.missing.filter(
                        (document: any) => document.section === section.key,
                      );
                      if (sectionMissing.length === 0) return null;
                      return (
                        <View key={section.key} style={{ marginBottom: 8 }}>
                          <Text style={styles.alertSectionLabel}>
                            {section.label}
                          </Text>
                          <View style={styles.chipWrap}>
                            {sectionMissing.map((document: any) => (
                              <View
                                key={document.type}
                                style={styles.missingChip}
                              >
                                <Text style={styles.missingChipText}>
                                  {document.label}
                                </Text>
                              </View>
                            ))}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            ) : null}

            {documentAlerts.support.length > 0 ? (
              <View style={[styles.alertBox, styles.supportAlertBox]}>
                <View style={styles.alertHeader}>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => setSupportDocsOpen((open) => !open)}
                    style={styles.alertToggle}
                  >
                    <MaterialIcons
                      name="support-agent"
                      size={18}
                      color="#b45309"
                    />
                    <Text style={styles.supportAlertTitle}>
                      Documents needing support
                    </Text>
                    <View style={styles.supportCount}>
                      <Text style={styles.supportCountText}>
                        {documentAlerts.support.length}
                      </Text>
                    </View>
                    <MaterialIcons
                      name={supportDocsOpen ? "expand-less" : "expand-more"}
                      size={20}
                      color="#b45309"
                    />
                  </TouchableOpacity>
                  {canEditParticipant ? (
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() => switchTab("id-proofs-bank-details")}
                    >
                      <Text style={styles.alertLinkText}>Review documents</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                {supportDocsOpen ? (
                  <View style={styles.alertBody}>
                    <View style={styles.chipWrap}>
                      {documentAlerts.support.map((document: any) => (
                        <View key={document.type} style={styles.supportChip}>
                          <Text style={styles.supportChipText}>
                            {document.label} —{" "}
                            {document.supportType ===
                            DOCUMENT_SUPPORT_TYPES.CORRECTION
                              ? "Needs correction"
                              : "Needs support obtaining"}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* Resilience dial */}
      <View style={{ marginTop: 16 }}>
        <ParticipantResilienceCard
          adaptiveSurveys={subresources.adaptiveSurveys}
          absorptiveSurveys={subresources.absorptiveSurveys}
          transformativeSurveys={subresources.transformativeSurveys}
          selection={calcSelection}
          onSelectionChange={handleSelectionChange}
          canEdit={canEditParticipant}
          saving={calculatingResilience}
          onCalculate={() => void handleCalculateResilience()}
        />
      </View>

      <View style={{ marginTop: 18 }}>
        <WebSelectField
          label="Profile section"
          labelVariant="selector"
          value={resolvedTabSlug}
          options={visibleTabs.map((tab) => ({
            value: tab.slug,
            label: tab.label,
          }))}
          onChange={switchTab}
          placeholder="Select section"
          searchable={false}
          presentation="sheet"
          containerStyle={{ marginBottom: 12 }}
        />

        <View style={styles.tabContentCard}>
          <Text style={styles.tabContentEyebrow}>Profile Section</Text>
          <Text style={styles.tabContentTitle}>{activeTab}</Text>
          <Text style={styles.tabContentText}>{PROFILE_PLACEHOLDER}</Text>
        </View>
      </View>

      {showEditModal ? (
        <ParticipantEditModal
          visible={showEditModal}
          beneficiary={beneficiary}
          programs={livelihoodPrograms}
          initialTab={editInitialTab}
          onClose={() => setShowEditModal(false)}
          onSaved={async () => {
            await load(true);
          }}
          onNotify={notify}
        />
      ) : null}

      <WebModal
        visible={showPhotoSource}
        title={
          beneficiary.photoUrl
            ? "Replace profile photo"
            : "Add profile photo"
        }
        subtitle="Choose where the new profile photo comes from."
        icon="photo-camera"
        onClose={() => {
          if (!uploadingPhoto) setShowPhotoSource(false);
        }}
        footer={
          <TouchableOpacity
            activeOpacity={0.75}
            disabled={uploadingPhoto}
            style={styles.photoCloseButton}
            onPress={() => setShowPhotoSource(false)}
          >
            <Text style={styles.photoCloseText}>Close</Text>
          </TouchableOpacity>
        }
      >
        <View style={{ gap: 10 }}>
          <TouchableOpacity
            activeOpacity={0.8}
            disabled={uploadingPhoto}
            style={styles.photoOption}
            onPress={() => void handlePickPhoto("library")}
          >
            <View style={styles.photoOptionIcon}>
              <MaterialIcons name="upload" size={20} color={EDU.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.photoOptionTitle}>Upload Photo</Text>
              <Text style={styles.photoOptionHint}>
                Choose an image from the device library.
              </Text>
            </View>
            {uploadingPhoto ? (
              <ActivityIndicator size="small" color={EDU.primary} />
            ) : null}
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            disabled={uploadingPhoto}
            style={styles.photoOption}
            onPress={() => void handlePickPhoto("camera")}
          >
            <View style={styles.photoOptionIcon}>
              <MaterialIcons
                name="photo-camera"
                size={20}
                color={EDU.primary}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.photoOptionTitle}>Take Photo</Text>
              <Text style={styles.photoOptionHint}>
                Capture a new photo with the device camera.
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      </WebModal>

      <ConfirmDialog
        visible={showMigrateConfirm}
        title={
          beneficiary.isMigrated
            ? "Unmark as Migrated"
            : "Mark as Migrated"
        }
        message={
          beneficiary.isMigrated
            ? "Are you sure you want to unmark this participant as migrated?"
            : "Are you sure you want to mark this participant as migrated?"
        }
        confirmText={beneficiary.isMigrated ? "Unmark" : "Mark as Migrated"}
        variant="primary"
        onClose={() => setShowMigrateConfirm(false)}
        onConfirm={() => void handleToggleMigrated()}
      />

      <ConfirmDialog
        visible={showDeleteConfirm}
        title="Delete Participant"
        message="Are you sure you want to permanently delete this participant? All associated records (income, family, livestock, surveys) will be removed. This action cannot be undone."
        confirmText="Delete"
        variant="danger"
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={() => void handleDeleteParticipant()}
      />

      <PhotoLightbox
        visible={Boolean(lightboxPhoto)}
        src={lightboxPhoto}
        alt="Participant photo"
        onClose={() => setLightboxPhoto(null)}
      />
    </StackScreen>
  );
}

function ProfileField({
  label,
  value,
  full,
  mono,
}: {
  label: string;
  value: string;
  full?: boolean;
  mono?: boolean;
}) {
  return (
    <View style={[styles.fieldCell, full && styles.fieldCellFull]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={[styles.fieldValue, mono && styles.mono]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    marginBottom: 14,
  },
  backLinkText: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 1.05,
    textTransform: "uppercase",
    color: EDU.slate500,
  },
  pageHeader: {
    marginBottom: 14,
  },
  eyebrow: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 1.05,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 5,
  },
  pageTitle: {
    fontSize: 25,
    lineHeight: 30,
    fontWeight: "700",
    letterSpacing: -0.3,
    color: EDU.onSurface,
  },
  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  headerActionButton: {
    minHeight: 36,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.25)",
    backgroundColor: EDU.surfaceContainer,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  headerActionText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  exportButton: {
    minHeight: 36,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    shadowColor: EDU.primary,
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  exportButtonText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: "#ffffff",
  },
  deleteButton: {
    minHeight: 36,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(186,26,26,0.2)",
    backgroundColor: EDU.errorContainer,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  deleteButtonText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: EDU.onErrorContainer,
  },
  restrictedBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#bae6fd",
    backgroundColor: "#f0f9ff",
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 14,
  },
  restrictedText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    color: "#075985",
  },
  solutionBanner: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 14,
    gap: 8,
  },
  solutionBannerBody: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  solutionBannerTitle: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: "700",
  },
  solutionBannerText: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 17,
  },
  solutionBannerButton: {
    alignSelf: "flex-start",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
    backgroundColor: "rgba(255,255,255,0.65)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginLeft: 28,
  },
  solutionBannerButtonText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: "700",
  },
  heroCard: {
    borderRadius: 16,
    backgroundColor: EDU.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    padding: 16,
    overflow: "hidden",
    ...EDU_SHADOW,
  },
  heroBlob: {
    position: "absolute",
    right: -50,
    top: -55,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: "rgba(0,132,110,0.045)",
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatarWrap: {
    width: 88,
    height: 88,
    flexShrink: 0,
  },
  cameraButton: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: EDU.surfaceContainerLowest,
    backgroundColor: EDU.primary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  heroName: {
    fontSize: 21,
    lineHeight: 26,
    fontWeight: "700",
    color: EDU.onSurface,
    letterSpacing: -0.2,
    textTransform: "capitalize",
  },
  heroBadges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 7,
  },
  activeBadge: {
    borderRadius: 999,
    backgroundColor: EDU.primaryFixed,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  activeBadgeText: {
    fontSize: 9.5,
    lineHeight: 13,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onPrimaryFixed,
  },
  migratedBadge: {
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainerHigh,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  migratedBadgeText: {
    fontSize: 9.5,
    lineHeight: 13,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  heroDescription: {
    marginTop: 12,
    fontSize: 13.5,
    lineHeight: 20,
    color: EDU.onSurfaceVariant,
  },
  heroDivider: {
    height: 1,
    backgroundColor: "rgba(188,202,196,0.16)",
    marginVertical: 15,
  },
  profileGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 13,
  },
  fieldCell: {
    width: "48%",
  },
  fieldCellFull: {
    width: "100%",
  },
  fieldLabel: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.65,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 2,
  },
  fieldValue: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  mono: { fontFamily: "monospace", letterSpacing: 0.3 },
  alertsWrap: {
    marginTop: 15,
    gap: 10,
  },
  alertBox: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  missingAlertBox: {
    borderColor: "rgba(186,26,26,0.2)",
    backgroundColor: "rgba(255,218,214,0.16)",
  },
  supportAlertBox: {
    borderColor: "rgba(245,158,11,0.45)",
    backgroundColor: "#fffbeb",
  },
  alertHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  alertToggle: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minWidth: 0,
  },
  missingAlertTitle: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    color: EDU.error,
  },
  supportAlertTitle: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    color: "#92400e",
  },
  missingCount: {
    borderRadius: 999,
    backgroundColor: "rgba(255,218,214,0.8)",
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  missingCountText: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: "700",
    color: EDU.onErrorContainer,
  },
  supportCount: {
    borderRadius: 999,
    backgroundColor: "#fde68a",
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  supportCountText: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: "700",
    color: "#78350f",
  },
  alertLinkText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    color: EDU.primary,
  },
  alertBody: {
    borderTopWidth: 1,
    borderTopColor: "rgba(188,202,196,0.25)",
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  alertSectionLabel: {
    fontSize: 9.5,
    lineHeight: 13,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 5,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  missingChip: {
    borderRadius: 999,
    backgroundColor: "rgba(255,218,214,0.75)",
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  missingChipText: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: "600",
    color: EDU.onErrorContainer,
  },
  supportChip: {
    borderRadius: 999,
    backgroundColor: "#fef3c7",
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  supportChipText: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: "600",
    color: "#92400e",
  },
  tabContentCard: {
    borderRadius: 16,
    backgroundColor: EDU.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    padding: 18,
    minHeight: 120,
    ...EDU_SHADOW,
  },
  tabContentEyebrow: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: EDU.primary,
    marginBottom: 4,
  },
  tabContentTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "700",
    color: EDU.onSurface,
    marginBottom: 6,
  },
  tabContentText: {
    fontSize: 13,
    lineHeight: 19,
    color: EDU.onSurfaceVariant,
  },
  photoCloseButton: {
    minHeight: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: EDU.surfaceContainerLowest,
  },
  photoCloseText: {
    fontSize: 13,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  photoOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: EDU.surfaceContainerHigh,
    backgroundColor: EDU.surfaceContainerLowest,
    padding: 12,
  },
  photoOptionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,104,87,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  photoOptionTitle: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  photoOptionHint: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 15,
    color: EDU.onSurfaceVariant,
  },
  toastWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    top: 76,
    alignItems: "center",
    zIndex: 50,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    maxWidth: 520,
    borderRadius: 12,
    backgroundColor: EDU.onSurface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    ...EDU_SHADOW_LG,
    elevation: 14,
  },
  toastText: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: "#ffffff",
  },
});
