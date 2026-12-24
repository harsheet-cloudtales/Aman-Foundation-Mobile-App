import {
  WebDateField,
  WebSelectField,
  WebTextField,
} from "@/components/ui/FormFields";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorNotice } from "@/components/ui/kit";
import { WebModal } from "@/components/ui/WebModal";
import { api } from "@/lib/api";
import {
  applyBankAccountState,
  createEmptyDocumentsState,
  DOCUMENT_SUPPORT_TYPES,
  serializeDocuments,
  validateDocuments,
} from "@/lib/beneficiaryDocuments";
import { errorMessage, todayInput } from "@/lib/format";
import {
  DEFAULT_PRIMARY_INCOME,
  PRIMARY_INCOME_CATEGORIES,
} from "@/lib/incomeCategories";
import {
  getDistrictsForState,
  INDIA_STATES,
  withCurrentOption,
} from "@/lib/indiaLocations";
import {
  buildKyrProfilePrefill,
  KYR_PROFILE_QUESTION_IDS,
} from "@/lib/kyr/kyrFormSchema";
import { useAuth } from "@/lib/useAuth";
import {
  digitsOnly,
  toBankAccountInput,
  toIfscInput,
  toMobileInput,
  toPersonNameInput,
  validateAmount,
  validateBankAccount,
  validateDateNotFuture,
  validateIfsc,
  validateInteger,
  validateMobile,
  validatePersonName,
  validateRequired,
} from "@/lib/validation";
import { MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { EDU } from "../educationTheme";
import { BeneficiaryDocumentsFields } from "./BeneficiaryDocumentsFields";
import { KyrSurveyForm } from "./KyrSurveyForm";
import type { StudentBeneficiary } from "./types";

interface PickedPhoto {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
}

interface AddParentForm {
  name: string;
  gender: string;
  dob: string;
  mobNumber: string;
  caste: string;
  religion: string;
  state: string;
  district: string;
  block: string;
  ward: string;
  village: string;
  pincode: string;
  landmark: string;
  primaryIncomeType: string;
  primaryIncomeOther: string;
  monthlyIncome: string;
  householdSize: string;
  emergencyContact: string;
  tier: string;
  documents: Record<string, any>;
  bankName: string;
  bankAccountNo: string;
  bankIfsc: string;
  programId: string;
}

const EMPTY_ADD_FORM: AddParentForm = {
  name: "",
  gender: "",
  dob: "",
  mobNumber: "",
  caste: "",
  religion: "",
  state: "",
  district: "",
  block: "",
  ward: "",
  village: "",
  pincode: "",
  landmark: "",
  primaryIncomeType: DEFAULT_PRIMARY_INCOME,
  primaryIncomeOther: "",
  monthlyIncome: "",
  householdSize: "4",
  emergencyContact: "",
  tier: "Tier 2",
  documents: {},
  bankName: "",
  bankAccountNo: "",
  bankIfsc: "",
  programId: "",
};

type Step = "link" | "details" | "kyr";

/**
 * Link Parents + Add Parents Details, aligned with the web app's
 * education/students/[id] modals and components/AddBeneficiaryModal.jsx.
 */
export function LinkParentsModal({
  visible,
  studentEndpoint,
  onClose,
  onLinked,
  onNotify,
}: {
  visible: boolean;
  studentEndpoint: string;
  onClose: () => void;
  onLinked: () => Promise<void> | void;
  onNotify?: (message: string, tone?: "success" | "error" | "info") => void;
}) {
  const { user, can } = useAuth();
  const studentId = studentEndpoint.split("/").pop() || "";
  const roleCode = String(user?.roleName || "").trim().toUpperCase();
  const allPrograms = roleCode === "FELLOW";
  const canUploadPhoto = can("participants", "WRITE");

  const [step, setStep] = useState<Step>("link");
  const [beneficiaries, setBeneficiaries] = useState<StudentBeneficiary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [linkingId, setLinkingId] = useState<string | null>(null);

  const [villages, setVillages] = useState<string[]>([]);
  const [villagesLoading, setVillagesLoading] = useState(false);
  const [villagesLoadError, setVillagesLoadError] = useState("");
  const [livelihoodPrograms, setLivelihoodPrograms] = useState<any[]>([]);

  const [addForm, setAddForm] = useState<AddParentForm>({
    ...EMPTY_ADD_FORM,
    documents: createEmptyDocumentsState(),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [addError, setAddError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [confirmRemovePhoto, setConfirmRemovePhoto] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setStep("link");
    setSearch("");
    setError(null);
    setLinkingId(null);
    setAddForm({
      ...EMPTY_ADD_FORM,
      documents: createEmptyDocumentsState(),
    });
    setErrors({});
    setAddError(null);
    setSaving(false);
    setUploadingPhoto(false);
    setPhoto(null);
    setConfirmRemovePhoto(false);

    setLoading(true);
    api
      .get<{ success: boolean; data?: StudentBeneficiary[] }>(
        "/api/beneficiaries/lookup",
      )
      .then((response) => {
        if (!cancelled) setBeneficiaries(response.data || []);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Could not load participants."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    setVillagesLoading(true);
    setVillagesLoadError("");
    api
      .get<{ success: boolean; data?: string[]; error?: string }>(
        "/api/village-assessments/villages",
      )
      .then((response) => {
        if (cancelled) return;
        if (response.success) {
          setVillages(Array.isArray(response.data) ? response.data : []);
          setVillagesLoadError("");
        } else {
          setVillagesLoadError(response.error || "Could not load villages.");
        }
      })
      .catch(() => {
        if (!cancelled) setVillagesLoadError("Could not load villages.");
      })
      .finally(() => {
        if (!cancelled) setVillagesLoading(false);
      });

    api
      .get<{ success: boolean; data?: { programs?: any[] } }>(
        `/api/livelihood/programs${allPrograms ? "?all=true" : ""}`,
      )
      .then((response) => {
        if (!cancelled && response.success) {
          setLivelihoodPrograms(response.data?.programs || []);
        }
      })
      .catch(() => {
        // Program choices stay empty; validation will surface the required field.
      });

    return () => {
      cancelled = true;
    };
  }, [visible, allPrograms]);

  const filteredBeneficiaries = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return beneficiaries;
    return beneficiaries.filter(
      (item) =>
        (item.name || "").toLowerCase().includes(term) ||
        (item.enrolmentId || "").toLowerCase().includes(term) ||
        (item.village || "").toLowerCase().includes(term),
    );
  }, [beneficiaries, search]);

  const handleLink = async (beneficiaryId: string) => {
    if (linkingId) return;
    setLinkingId(beneficiaryId);
    setError(null);
    try {
      await api.patch(studentEndpoint, { beneficiaryId });
      await onLinked();
      onNotify?.("Parents linked", "success");
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to link parents"));
    } finally {
      setLinkingId(null);
    }
  };

  const stateOptions = useMemo(
    () =>
      withCurrentOption(
        INDIA_STATES.map((state: { name: string }) => state.name),
        addForm.state,
      ).map((state) => ({ value: state, label: state })),
    [addForm.state],
  );
  const districtOptions = useMemo(
    () =>
      withCurrentOption(
        getDistrictsForState(addForm.state),
        addForm.district,
      ).map((district) => ({ value: district, label: district })),
    [addForm.state, addForm.district],
  );
  const villageOptions = useMemo(
    () => villages.map((village) => ({ value: village, label: village })),
    [villages],
  );
  const programOptions = useMemo(
    () =>
      livelihoodPrograms.map((program: any) => ({
        value: program.id,
        label: program.name,
      })),
    [livelihoodPrograms],
  );

  const updateField = <K extends keyof AddParentForm>(
    key: K,
    value: AddParentForm[K],
  ) => {
    setAddForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[String(key)]) return prev;
      const next = { ...prev };
      delete next[String(key)];
      return next;
    });
    if (addError) setAddError(null);
  };

  const updateDocument = (type: string, patch: Record<string, any>) => {
    setAddForm((prev) => ({
      ...prev,
      documents: {
        ...prev.documents,
        [type]: { ...prev.documents[type], ...patch },
      },
    }));
    setErrors((prev) => {
      if (!prev[type]) return prev;
      const next = { ...prev };
      delete next[type];
      return next;
    });
    if (addError) setAddError(null);
  };

  const hasBankDetails = Boolean(
    addForm.bankName.trim() ||
      addForm.bankAccountNo.trim() ||
      addForm.bankIfsc.trim(),
  );
  const bankSupportType = addForm.documents?.BANK_ACCOUNT?.supportType || null;

  const updateBankSupport = (checked: boolean) => {
    updateDocument("BANK_ACCOUNT", {
      supportType: checked
        ? hasBankDetails
          ? DOCUMENT_SUPPORT_TYPES.CORRECTION
          : DOCUMENT_SUPPORT_TYPES.CREATION
        : null,
      answered: true,
    });
  };

  const parsedMonthlyIncome = parseFloat(addForm.monthlyIncome);
  const annualIncome = Number.isFinite(parsedMonthlyIncome)
    ? parsedMonthlyIncome * 12
    : "";

  const validateForm = () => {
    const validationErrors: Record<string, string> = {};

    const nameError = validatePersonName(addForm.name, { required: true });
    if (nameError) validationErrors.name = nameError;

    const dobError = validateDateNotFuture(addForm.dob, {
      required: true,
      label: "Date of birth",
    });
    if (dobError) validationErrors.dob = dobError;

    const requiredFields: [keyof AddParentForm, string][] = [
      ["gender", "Gender"],
      ["caste", "Caste"],
      ["religion", "Religion"],
      ["state", "State"],
      ["district", "District"],
      ["block", "Block"],
      ["ward", "Ward / GP"],
      ["village", "Village"],
      ["landmark", "Nearby landmark"],
      ["primaryIncomeType", "Primary income category"],
      ["tier", "Socio-economic tier"],
      ["programId", "Livelihood program"],
    ];

    for (const [key, label] of requiredFields) {
      const message = validateRequired(addForm[key], label);
      if (message) validationErrors[String(key)] = message;
    }

    if (addForm.primaryIncomeType === "Other") {
      const otherIncomeError = validateRequired(
        addForm.primaryIncomeOther,
        "Income category",
      );
      if (otherIncomeError) validationErrors.primaryIncomeOther = otherIncomeError;
    }

    if (addForm.pincode && !/^\d{6}$/.test(addForm.pincode)) {
      validationErrors.pincode = "Pincode must be exactly 6 digits";
    }

    const validators: [string, string | null][] = [
      ["mobNumber", validateMobile(addForm.mobNumber, { required: true })],
      [
        "emergencyContact",
        validateMobile(addForm.emergencyContact, { required: true }),
      ],
      ["bankAccountNo", validateBankAccount(addForm.bankAccountNo)],
      ["bankIfsc", validateIfsc(addForm.bankIfsc)],
      [
        "monthlyIncome",
        validateAmount(addForm.monthlyIncome, { required: true, min: 0 }),
      ],
      [
        "householdSize",
        validateInteger(addForm.householdSize, {
          required: true,
          min: 1,
          max: 20,
        }),
      ],
    ];

    for (const [key, message] of validators) {
      if (message) validationErrors[key] = message;
    }

    Object.assign(validationErrors, validateDocuments(addForm.documents));
    return validationErrors;
  };

  const showErrors = (nextErrors: Record<string, string>) => {
    setErrors(nextErrors);
    const first = Object.values(nextErrors)[0] || null;
    setAddError(first);
  };

  const handleNext = () => {
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      showErrors(validationErrors);
      return;
    }
    setErrors({});
    setAddError(null);
    setStep("kyr");
  };

  const createBeneficiary = async (surveyPayload: any | null) => {
    if (saving) return;
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      showErrors(validationErrors);
      setStep("details");
      return;
    }
    setErrors({});
    setAddError(null);
    setSaving(true);

    try {
      const randomNum = Math.floor(100 + Math.random() * 900);
      const randomLetter = String.fromCharCode(
        65 + Math.floor(Math.random() * 26),
      );
      const enrolmentId = `BEN-${randomNum}-${randomLetter}`;
      const composedAddress =
        [
          addForm.village,
          addForm.landmark,
          addForm.ward,
          addForm.block,
          addForm.district,
          addForm.state,
          addForm.pincode,
        ]
          .map((value) => (value || "").trim())
          .filter(Boolean)
          .join(", ") || null;

      const resolvedIncomeType =
        addForm.primaryIncomeType === "Other"
          ? addForm.primaryIncomeOther.trim() || "Other"
          : addForm.primaryIncomeType;
      const monthlyIncomeValue =
        addForm.monthlyIncome !== ""
          ? parseFloat(addForm.monthlyIncome)
          : null;
      const documentRows = serializeDocuments(
        applyBankAccountState(addForm.documents, hasBankDetails),
      );
      const documentMap = new Map(
        documentRows.map((document: any) => [document.type, document]),
      );
      const legacyDocumentValue = (type: string) => {
        const document = documentMap.get(type) as any;
        return document?.hasDocument ? document.identifier || null : null;
      };

      const response = await api.post<{
        success?: boolean;
        data?: { id?: string };
        error?: string;
      }>("/api/beneficiaries", {
        enrolmentId,
        name: addForm.name.trim(),
        gender: addForm.gender || null,
        dob: addForm.dob || null,
        mobNumber: addForm.mobNumber || null,
        emergencyContact: addForm.emergencyContact || null,
        caste: addForm.caste || null,
        religion: addForm.religion || null,
        address: composedAddress,
        landmark: addForm.landmark || null,
        state: addForm.state || null,
        district: addForm.district || null,
        block: addForm.block || null,
        ward: addForm.ward || null,
        village: addForm.village || null,
        householdSize: addForm.householdSize
          ? parseInt(addForm.householdSize, 10)
          : 4,
        primaryIncomeType: resolvedIncomeType || null,
        annualIncome:
          monthlyIncomeValue !== null && Number.isFinite(monthlyIncomeValue)
            ? monthlyIncomeValue * 12
            : null,
        monthlyIncome:
          monthlyIncomeValue !== null && Number.isFinite(monthlyIncomeValue)
            ? monthlyIncomeValue
            : null,
        tier: addForm.tier,
        aadhar: legacyDocumentValue("AADHAAR"),
        panCard: legacyDocumentValue("PAN"),
        voterId: legacyDocumentValue("VOTER_ID"),
        rationCard: legacyDocumentValue("RATION_CARD"),
        documents: documentRows,
        bankName: addForm.bankName || null,
        bankAccountNo: addForm.bankAccountNo || null,
        bankIfsc: addForm.bankIfsc || null,
        programId: addForm.programId,
        ...(studentId ? { studentId } : {}),
        ...(studentId && surveyPayload
          ? { resilienceSurvey: surveyPayload }
          : {}),
      });

      if (response?.success === false) {
        throw new Error(response.error || "Failed to register participant");
      }

      const createdId = response?.data?.id;
      let photoUploadFailed = false;
      if (photo && canUploadPhoto && createdId) {
        setUploadingPhoto(true);
        try {
          const body = new FormData();
          body.append("photo", {
            uri: photo.uri,
            name: photo.fileName || `participant-photo-${Date.now()}.jpg`,
            type: photo.mimeType || "image/jpeg",
          } as unknown as Blob);
          await api.upload(`/api/beneficiaries/${createdId}/photo`, body);
        } catch {
          photoUploadFailed = true;
        } finally {
          setUploadingPhoto(false);
        }
      }

      if (surveyPayload) {
        onNotify?.(
          `Registered new participant: ${addForm.name.trim()}`,
          "success",
        );
      } else {
        onNotify?.(
          `${addForm.name.trim()} saved and linked to the student. The KYR form can be filled later.`,
          "success",
        );
      }
      if (photoUploadFailed) {
        onNotify?.(
          "Participant saved, but the profile photo could not be uploaded. You can add it later from their profile.",
          "error",
        );
      }
      await onLinked();
      onClose();
    } catch (err) {
      const message = errorMessage(
        err,
        "Failed to add participant. Please try again.",
      );
      setAddError(message);
      onNotify?.(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateWithoutKyr = () => {
    if (saving) return;
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      showErrors(validationErrors);
      return;
    }
    setErrors({});
    setAddError(null);
    void createBeneficiary(null);
  };

  const pickPhoto = async (source: "library" | "camera") => {
    const permission =
      source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      onNotify?.(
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
    setPhoto({
      uri: asset.uri,
      fileName: asset.fileName,
      mimeType: asset.mimeType,
    });
  };

  const kyrProfileFields = useMemo(
    () => buildKyrProfilePrefill(addForm as unknown as Record<string, any>),
    [addForm],
  );

  const stepSubtitle =
    step === "details"
      ? "Step 1 of 2 — Basic details, documents and program assignment for the parent/guardian."
      : step === "kyr"
        ? "Step 2 of 2 — Fill the KYR form for this household."
        : undefined;

  const footer =
    step === "details" ? (
      <View style={{ gap: 8 }}>
        <TouchableOpacity
          disabled={saving || uploadingPhoto}
          onPress={handleNext}
          style={[
            styles.primaryButton,
            (saving || uploadingPhoto) && { opacity: 0.55 },
          ]}
        >
          <Text style={styles.primaryButtonText}>Next: KYR Form</Text>
          <MaterialIcons name="arrow-forward" size={16} color="#ffffff" />
        </TouchableOpacity>
        <TouchableOpacity
          disabled={saving || uploadingPhoto}
          onPress={handleCreateWithoutKyr}
          style={[
            styles.outlinePrimaryButton,
            (saving || uploadingPhoto) && { opacity: 0.55 },
          ]}
        >
          {saving ? (
            <ActivityIndicator size="small" color={EDU.primary} />
          ) : null}
          <Text style={styles.outlinePrimaryText}>
            {saving ? "Saving..." : "Save & Fill KYR Later"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          disabled={saving || uploadingPhoto}
          onPress={onClose}
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryButtonText}>Cancel</Text>
        </TouchableOpacity>
      </View>
    ) : undefined;

  return (
    <>
      <WebModal
        visible={visible}
        title={step === "link" ? "Link Parents" : "Add Parents Details"}
        subtitle={stepSubtitle}
        icon={step === "link" ? "link" : "person-add"}
        onClose={onClose}
        footer={footer}
      >
        {step === "link" ? (
          <>
            <Text style={styles.description}>
              Search and select an existing participant, or add parents&apos;
              details.
            </Text>
            <TouchableOpacity
              onPress={() => setStep("details")}
              style={styles.addButton}
              activeOpacity={0.8}
            >
              <MaterialIcons name="person-add" size={18} color="#ffffff" />
              <Text style={styles.addButtonText}>Add Parents Details</Text>
            </TouchableOpacity>
            {error ? (
              <View style={{ marginBottom: 12 }}>
                <ErrorNotice message={error} />
              </View>
            ) : null}
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search participants..."
              placeholderTextColor="rgba(61,73,69,0.7)"
              style={styles.searchInput}
              autoCapitalize="none"
            />
            {loading ? (
              <Text style={styles.emptyText}>Loading participants...</Text>
            ) : filteredBeneficiaries.length === 0 ? (
              <Text style={styles.emptyText}>
                No participants found. Use Add Parents Details to create one.
              </Text>
            ) : (
              <View style={{ gap: 8 }}>
                {filteredBeneficiaries.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    disabled={Boolean(linkingId)}
                    onPress={() => void handleLink(item.id)}
                    style={[
                      styles.option,
                      linkingId && { opacity: 0.6 },
                    ]}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.optionTitle}>
                      {item.name}
                      {item.enrolmentId ? (
                        <Text style={styles.optionMeta}>
                          {"  "}
                          {item.enrolmentId}
                        </Text>
                      ) : null}
                    </Text>
                    {item.village || item.district ? (
                      <Text style={styles.optionSub}>
                        {[item.village, item.district]
                          .filter(Boolean)
                          .join(", ")}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </>
        ) : (
          <>
            <View style={styles.stepRow}>
              <Text
                style={[
                  styles.stepText,
                  step === "details" && styles.stepTextActive,
                ]}
              >
                1. Basic Details
              </Text>
              <View style={styles.stepLine} />
              <Text
                style={[
                  styles.stepText,
                  step === "kyr" && styles.stepTextActive,
                ]}
              >
                2. KYR Form
              </Text>
            </View>

            {step === "details" ? (
              <>
                {addError ? (
                  <View style={{ marginBottom: 12 }}>
                    <ErrorNotice message={addError} />
                  </View>
                ) : null}
                <Text style={styles.basicNote}>
                  Basic details are required. Identity proofs and bank details
                  are optional — select <Text style={{ fontWeight: "700" }}>Yes</Text>{" "}
                  only for the documents the participant has.
                </Text>

                {canUploadPhoto ? (
                  <View style={styles.photoBox}>
                    <View style={styles.photoAvatar}>
                      {photo?.uri ? (
                        <Image source={{ uri: photo.uri }} style={styles.photoImage} />
                      ) : (
                        <Text style={styles.photoInitial}>
                          {(addForm.name || "P").charAt(0).toUpperCase()}
                        </Text>
                      )}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.photoTitle}>
                        PROFILE PHOTO{" "}
                        <Text style={styles.photoOptional}>(optional)</Text>
                      </Text>
                      <View style={styles.photoActions}>
                        <TouchableOpacity
                          disabled={saving || uploadingPhoto}
                          onPress={() => void pickPhoto("library")}
                          style={styles.photoButton}
                        >
                          <MaterialIcons name="upload" size={15} color={EDU.primary} />
                          <Text style={styles.photoButtonText}>Upload Photo</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          disabled={saving || uploadingPhoto}
                          onPress={() => void pickPhoto("camera")}
                          style={[styles.photoButton, styles.photoButtonPrimary]}
                        >
                          <MaterialIcons name="photo-camera" size={15} color="#ffffff" />
                          <Text style={[styles.photoButtonText, { color: "#ffffff" }]}>
                            Take Photo
                          </Text>
                        </TouchableOpacity>
                        {photo ? (
                          <TouchableOpacity
                            disabled={saving || uploadingPhoto}
                            onPress={() => setConfirmRemovePhoto(true)}
                            style={styles.photoRemove}
                          >
                            <Text style={styles.photoRemoveText}>Remove</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                      {photo ? (
                        <Text style={styles.photoFilename} numberOfLines={1}>
                          {photo.fileName || "Camera photo selected"}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ) : null}

                <WebTextField
                  label="Full Name"
                  required
                  value={addForm.name}
                  onChangeText={(value) => updateField("name", toPersonNameInput(value))}
                  placeholder="e.g. Joynal Abedin"
                  maxLength={60}
                  error={errors.name}
                />
                <WebDateField
                  label="Date of Birth"
                  required
                  max={todayInput()}
                  value={addForm.dob}
                  onChange={(value) => updateField("dob", value)}
                  error={errors.dob}
                />
                <WebSelectField
                  label="Gender"
                  required
                  value={addForm.gender}
                  options={[
                    { value: "Male", label: "Male" },
                    { value: "Female", label: "Female" },
                    { value: "Don't want to respond", label: "Don't want to respond" },
                    { value: "Others", label: "Others" },
                  ]}
                  onChange={(value) => updateField("gender", value)}
                  placeholder="— Select —"
                  searchable={false}
                  presentation="inline"
                  error={errors.gender}
                />
                <WebTextField
                  label="Mobile Number"
                  required
                  value={addForm.mobNumber}
                  onChangeText={(value) => updateField("mobNumber", toMobileInput(value))}
                  keyboardType="phone-pad"
                  maxLength={10}
                  placeholder="e.g. 9988771122"
                  hint="10 digits, numbers only (no +91)."
                  error={errors.mobNumber}
                />
                <WebTextField
                  label="Emergency Contact Number"
                  required
                  value={addForm.emergencyContact}
                  onChangeText={(value) =>
                    updateField("emergencyContact", toMobileInput(value))
                  }
                  keyboardType="phone-pad"
                  maxLength={10}
                  placeholder="e.g. 9988771100"
                  error={errors.emergencyContact}
                />
                <WebTextField
                  label="Caste"
                  required
                  value={addForm.caste}
                  onChangeText={(value) => updateField("caste", value)}
                  placeholder="e.g. General, SC, ST"
                  maxLength={40}
                  error={errors.caste}
                />
                <WebTextField
                  label="Religion"
                  required
                  value={addForm.religion}
                  onChangeText={(value) => updateField("religion", value)}
                  placeholder="e.g. Islam, Hinduism"
                  maxLength={40}
                  error={errors.religion}
                />
                <WebSelectField
                  label="State"
                  required
                  value={addForm.state}
                  options={stateOptions}
                  onChange={(value) => {
                    setAddForm((prev) => ({ ...prev, state: value, district: "" }));
                    setErrors((prev) => {
                      if (!prev.state && !prev.district) return prev;
                      const next = { ...prev };
                      delete next.state;
                      delete next.district;
                      return next;
                    });
                  }}
                  placeholder="— Select State —"
                  searchPlaceholder="Search states..."
                  searchable
                  presentation="sheet"
                  error={errors.state}
                />
                <WebSelectField
                  label="District"
                  required
                  value={addForm.district}
                  options={districtOptions}
                  onChange={(value) => updateField("district", value)}
                  placeholder={addForm.state ? "— Select District —" : "Select state first"}
                  searchPlaceholder="Search districts..."
                  emptyText="No districts found"
                  disabled={!addForm.state}
                  searchable
                  presentation="sheet"
                  error={errors.district}
                />
                <WebTextField
                  label="Block"
                  required
                  value={addForm.block}
                  onChangeText={(value) => updateField("block", value)}
                  placeholder="e.g. Kalgachia"
                  maxLength={60}
                  error={errors.block}
                />
                <WebTextField
                  label="Ward / GP"
                  required
                  value={addForm.ward}
                  onChangeText={(value) => updateField("ward", value)}
                  placeholder="e.g. Ward 2"
                  maxLength={40}
                  error={errors.ward}
                />
                <WebTextField
                  label="Pincode"
                  value={addForm.pincode}
                  onChangeText={(value) =>
                    updateField("pincode", digitsOnly(value).slice(0, 6))
                  }
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="e.g. 781319"
                  hint="6 digits (optional)"
                  error={errors.pincode}
                />
                <WebSelectField
                  label="Village"
                  required
                  value={addForm.village}
                  options={villageOptions}
                  onChange={(value) => updateField("village", value)}
                  placeholder={
                    villagesLoading
                      ? "Loading villages..."
                      : villages.length === 0
                        ? "No assessed villages available"
                        : "— Select Village —"
                  }
                  searchPlaceholder="Search villages..."
                  emptyText="No assessed village found"
                  disabled={villagesLoading || villages.length === 0}
                  searchable
                  presentation="sheet"
                  hint={
                    villagesLoadError
                      ? villagesLoadError
                      : villages.length === 0 && !villagesLoading
                        ? "Villages come from saved Village Assessments. Add a village assessment first."
                        : "Choose from villages saved in Village Assessments."
                  }
                  error={errors.village}
                />
                <WebTextField
                  label="Nearby Landmark"
                  required
                  value={addForm.landmark}
                  onChangeText={(value) => updateField("landmark", value)}
                  placeholder="e.g. Near Kalgachia College"
                  maxLength={120}
                  error={errors.landmark}
                />
                <WebSelectField
                  label="Primary Income Category"
                  required
                  value={addForm.primaryIncomeType}
                  options={PRIMARY_INCOME_CATEGORIES.map((category) => ({
                    value: category,
                    label: category,
                  }))}
                  onChange={(value) => updateField("primaryIncomeType", value)}
                  searchable={false}
                  presentation="inline"
                  error={errors.primaryIncomeType}
                />
                {addForm.primaryIncomeType === "Other" ? (
                  <WebTextField
                    label="Specify Income Category"
                    required
                    value={addForm.primaryIncomeOther}
                    onChangeText={(value) => updateField("primaryIncomeOther", value)}
                    placeholder="e.g. Fishing, Pension"
                    maxLength={60}
                    error={errors.primaryIncomeOther}
                  />
                ) : null}
                <WebSelectField
                  label="Socio-Economic Tier"
                  required
                  value={addForm.tier}
                  options={[
                    { value: "Tier 1", label: "Tier 1 (Critical)" },
                    { value: "Tier 2", label: "Tier 2 (Progressing)" },
                    { value: "Tier 3", label: "Tier 3 (Stable)" },
                  ]}
                  onChange={(value) => updateField("tier", value)}
                  searchable={false}
                  presentation="inline"
                  error={errors.tier}
                />
                <WebTextField
                  label="Monthly Income (₹)"
                  required
                  value={addForm.monthlyIncome}
                  onChangeText={(value) => updateField("monthlyIncome", value)}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 3750"
                  error={errors.monthlyIncome}
                />
                <WebTextField
                  label="Annual Income (₹) — Auto-calculated"
                  value={annualIncome === "" ? "" : String(annualIncome)}
                  editable={false}
                  placeholder="Calculated from monthly income"
                />
                <WebTextField
                  label="Household Size"
                  required
                  value={addForm.householdSize}
                  onChangeText={(value) =>
                    updateField(
                      "householdSize",
                      digitsOnly(value).slice(0, 2),
                    )
                  }
                  keyboardType="number-pad"
                  maxLength={2}
                  error={errors.householdSize}
                />

                <View style={styles.subsection}>
                  <Text style={styles.subsectionTitle}>
                    Identity Cards & Documents
                  </Text>
                  <Text style={styles.subsectionHint}>
                    Select Yes only for documents the participant has. When a
                    document is available, enter its number and tick the support
                    box if it needs correction. When it is not available, tick
                    the support box if help is needed to obtain it.
                  </Text>
                  <BeneficiaryDocumentsFields
                    documents={addForm.documents}
                    onUpdate={updateDocument}
                    errors={errors}
                  />
                </View>

                <View style={styles.subsection}>
                  <Text style={styles.subsectionTitle}>Bank Details</Text>
                  <Text style={styles.subsectionHint}>
                    Optional. Add these later from the participant profile if not
                    available now.
                  </Text>
                  <WebTextField
                    label="Bank Name"
                    value={addForm.bankName}
                    onChangeText={(value) => updateField("bankName", value)}
                    placeholder="e.g. State Bank of India"
                  />
                  <WebTextField
                    label="Account Number"
                    value={addForm.bankAccountNo}
                    onChangeText={(value) =>
                      updateField("bankAccountNo", toBankAccountInput(value))
                    }
                    keyboardType="number-pad"
                    maxLength={18}
                    placeholder="e.g. 30928409184"
                    error={errors.bankAccountNo}
                  />
                  <WebTextField
                    label="IFSC Code"
                    value={addForm.bankIfsc}
                    onChangeText={(value) =>
                      updateField("bankIfsc", toIfscInput(value))
                    }
                    maxLength={11}
                    autoCapitalize="characters"
                    placeholder="e.g. SBIN0007421"
                    error={errors.bankIfsc}
                  />
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => updateBankSupport(!Boolean(bankSupportType))}
                    style={styles.supportRow}
                  >
                    <MaterialIcons
                      name={
                        bankSupportType ? "check-box" : "check-box-outline-blank"
                      }
                      size={20}
                      color={bankSupportType ? EDU.primary : EDU.outline}
                    />
                    <Text style={styles.supportText}>
                      {hasBankDetails
                        ? "Needs help/support correcting the bank account details"
                        : "Needs help/support opening a bank account"}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.subsection}>
                  <WebSelectField
                    label="Livelihood Program"
                    required
                    value={addForm.programId}
                    options={programOptions}
                    onChange={(value) => updateField("programId", value)}
                    placeholder="— Select a program —"
                    searchPlaceholder="Search programs..."
                    emptyText="No programs found"
                    searchable
                    presentation="sheet"
                    error={errors.programId}
                    hint="The participant will be assigned to this program."
                  />
                </View>
              </>
            ) : (
              <KyrSurveyForm
                prefill={kyrProfileFields.prefill}
                hideQuestionIds={KYR_PROFILE_QUESTION_IDS}
                onBack={() => setStep("details")}
                onSubmit={(payload) => createBeneficiary(payload)}
              />
            )}
          </>
        )}
      </WebModal>

      <ConfirmDialog
        visible={confirmRemovePhoto}
        title="Remove Photo"
        message="Remove the selected participant photo?"
        confirmText="Remove"
        onClose={() => setConfirmRemovePhoto(false)}
        onConfirm={() => setPhoto(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  description: {
    fontSize: 14,
    lineHeight: 20,
    color: EDU.onSurfaceVariant,
    marginBottom: 16,
  },
  addButton: {
    minHeight: 40,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginBottom: 16,
  },
  addButtonText: { fontSize: 14, fontWeight: "600", color: "#ffffff" },
  searchInput: {
    minHeight: 38,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    borderRadius: 16,
    backgroundColor: EDU.surface,
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 14,
    color: EDU.onSurface,
    marginBottom: 16,
  },
  emptyText: {
    textAlign: "center",
    paddingVertical: 24,
    fontSize: 14,
    lineHeight: 20,
    color: EDU.onSurfaceVariant,
  },
  option: {
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    borderRadius: 16,
    padding: 12,
    backgroundColor: EDU.surfaceContainerLowest,
  },
  optionTitle: { fontSize: 14, fontWeight: "600", color: EDU.onSurface },
  optionMeta: { fontSize: 12, fontWeight: "400", color: EDU.onSurfaceVariant },
  optionSub: { marginTop: 2, fontSize: 12, color: EDU.onSurfaceVariant },
  stepRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 14,
  },
  stepText: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  stepTextActive: { color: EDU.primary },
  stepLine: { flex: 1, height: 1, backgroundColor: EDU.surfaceContainerHighest },
  basicNote: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "600",
    color: EDU.onSurfaceVariant,
    marginBottom: 14,
  },
  photoBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.3)",
    backgroundColor: "rgba(237,238,239,0.3)",
    padding: 12,
    marginBottom: 16,
  },
  photoAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: EDU.surface,
    backgroundColor: "rgba(0,104,87,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  photoImage: { width: "100%", height: "100%" },
  photoInitial: { fontSize: 18, fontWeight: "700", color: EDU.primary },
  photoTitle: {
    fontSize: 11.5,
    fontWeight: "700",
    letterSpacing: 0.4,
    color: EDU.onSurface,
  },
  photoOptional: {
    fontWeight: "500",
    letterSpacing: 0,
    textTransform: "none",
    color: EDU.onSurfaceVariant,
  },
  photoActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
    marginTop: 7,
  },
  photoButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  photoButtonPrimary: { backgroundColor: EDU.primary, borderColor: EDU.primary },
  photoButtonText: { fontSize: 11.5, fontWeight: "600", color: EDU.onSurface },
  photoRemove: { paddingHorizontal: 8, paddingVertical: 6 },
  photoRemoveText: { fontSize: 11.5, fontWeight: "600", color: "#e11d48" },
  photoFilename: {
    marginTop: 5,
    fontSize: 10.5,
    color: EDU.onSurfaceVariant,
  },
  subsection: {
    marginTop: 4,
    marginBottom: 16,
    paddingTop: 4,
  },
  subsectionTitle: {
    fontSize: 11.5,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.primary,
    marginBottom: 6,
  },
  subsectionHint: {
    fontSize: 10.5,
    lineHeight: 15,
    color: EDU.onSurfaceVariant,
    marginBottom: 10,
  },
  supportRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
    borderRadius: 8,
    backgroundColor: "rgba(243,244,245,0.6)",
    paddingHorizontal: 9,
    paddingVertical: 8,
    marginBottom: 12,
  },
  supportText: { flex: 1, fontSize: 11.5, lineHeight: 16, color: EDU.onSurface },
  primaryButton: {
    minHeight: 40,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  primaryButtonText: { fontSize: 14, fontWeight: "700", color: "#ffffff" },
  outlinePrimaryButton: {
    minHeight: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(0,104,87,0.3)",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    backgroundColor: EDU.surfaceContainerLowest,
  },
  outlinePrimaryText: { fontSize: 14, fontWeight: "600", color: EDU.primary },
  secondaryButton: {
    minHeight: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 9,
    backgroundColor: EDU.surfaceContainerLowest,
  },
  secondaryButtonText: { fontSize: 14, fontWeight: "500", color: EDU.onSurface },
});
