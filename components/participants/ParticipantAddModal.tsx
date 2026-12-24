import { BeneficiaryDocumentsFields } from "@/components/education/student-detail/BeneficiaryDocumentsFields";
import { KyrSurveyForm } from "@/components/education/student-detail/KyrSurveyForm";
import { EDU } from "@/components/education/educationTheme";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  WebDateField,
  WebSelectField,
  WebTextField,
} from "@/components/ui/FormFields";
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
import {
  participantsApi,
  type LivelihoodProgramSummary,
} from "@/lib/services/participants";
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
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type Step = "details" | "kyr";
type ToastTone = "success" | "error" | "info";

interface PickedPhoto {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
}

interface AddParticipantForm {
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

function createEmptyForm(): AddParticipantForm {
  return {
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
    documents: createEmptyDocumentsState(),
    bankName: "",
    bankAccountNo: "",
    bankIfsc: "",
    programId: "",
  };
}

/**
 * Mobile port of aman_foundation/src/components/AddBeneficiaryModal.jsx for the
 * Participants Master Registry, including the two-step details → KYR flow,
 * optional photo upload, documents, bank details and program assignment.
 */
export function ParticipantAddModal({
  visible,
  onClose,
  onCreated,
  onNotify,
}: {
  visible: boolean;
  onClose: () => void;
  onCreated?: () => void | Promise<void>;
  onNotify?: (message: string, tone?: ToastTone) => void;
}) {
  const { can } = useAuth();
  const canUploadPhoto = can("participants", "WRITE");

  const [step, setStep] = useState<Step>("details");
  const [form, setForm] = useState<AddParticipantForm>(createEmptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [addError, setAddError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [confirmRemovePhoto, setConfirmRemovePhoto] = useState(false);

  const [villages, setVillages] = useState<string[]>([]);
  const [villagesLoading, setVillagesLoading] = useState(false);
  const [villagesLoadError, setVillagesLoadError] = useState("");
  const [programs, setPrograms] = useState<LivelihoodProgramSummary[]>([]);

  const savingRef = useRef(false);

  useEffect(() => {
    if (!visible) return;

    let cancelled = false;
    setStep("details");
    setForm(createEmptyForm());
    setErrors({});
    setAddError(null);
    savingRef.current = false;
    setSaving(false);
    setUploadingPhoto(false);
    setPhoto(null);
    setConfirmRemovePhoto(false);
    setVillages([]);
    setPrograms([]);

    setVillagesLoading(true);
    setVillagesLoadError("");
    participantsApi
      .villages()
      .then((response) => {
        if (cancelled) return;
        if (response?.success) {
          setVillages(Array.isArray(response.data) ? response.data : []);
          setVillagesLoadError("");
        } else {
          setVillagesLoadError(response?.error || "Could not load villages.");
        }
      })
      .catch(() => {
        if (!cancelled) setVillagesLoadError("Could not load villages.");
      })
      .finally(() => {
        if (!cancelled) setVillagesLoading(false);
      });

    participantsApi
      .programs()
      .then((response) => {
        if (!cancelled && response?.success) {
          setPrograms(response.data?.programs || []);
        }
      })
      .catch(() => {
        // Program choices stay empty; validation will surface the required field.
      });

    return () => {
      cancelled = true;
    };
  }, [visible]);

  const updateField = <K extends keyof AddParticipantForm>(
    key: K,
    value: AddParticipantForm[K],
  ) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => {
      if (!previous[String(key)]) return previous;
      const next = { ...previous };
      delete next[String(key)];
      return next;
    });
    if (addError) setAddError(null);
  };

  const updateDocument = (type: string, patch: Record<string, any>) => {
    setForm((previous) => ({
      ...previous,
      documents: {
        ...previous.documents,
        [type]: { ...previous.documents[type], ...patch },
      },
    }));
    setErrors((previous) => {
      if (!previous[type]) return previous;
      const next = { ...previous };
      delete next[type];
      return next;
    });
    if (addError) setAddError(null);
  };

  const hasBankDetails = Boolean(
    form.bankName.trim() ||
      form.bankAccountNo.trim() ||
      form.bankIfsc.trim(),
  );
  const bankSupportType = form.documents?.BANK_ACCOUNT?.supportType || null;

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

  const stateOptions = useMemo(
    () =>
      withCurrentOption(
        INDIA_STATES.map((state: { name: string }) => state.name),
        form.state,
      ).map((state) => ({ value: state, label: state })),
    [form.state],
  );
  const districtOptions = useMemo(
    () =>
      withCurrentOption(
        getDistrictsForState(form.state),
        form.district,
      ).map((district) => ({ value: district, label: district })),
    [form.state, form.district],
  );
  const villageOptions = useMemo(
    () => villages.map((village) => ({ value: village, label: village })),
    [villages],
  );
  const programOptions = useMemo(
    () =>
      programs.map((program) => ({
        value: program.id,
        label: program.name,
      })),
    [programs],
  );

  const parsedMonthlyIncome = parseFloat(form.monthlyIncome);
  const annualIncome = Number.isFinite(parsedMonthlyIncome)
    ? parsedMonthlyIncome * 12
    : "";

  const validateForm = () => {
    const validationErrors: Record<string, string> = {};

    const nameError = validatePersonName(form.name, { required: true });
    if (nameError) validationErrors.name = nameError;

    const dobError = validateDateNotFuture(form.dob, {
      required: true,
      label: "Date of birth",
    });
    if (dobError) validationErrors.dob = dobError;

    const requiredFields: [keyof AddParticipantForm, string][] = [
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
      const message = validateRequired(form[key], label);
      if (message) validationErrors[String(key)] = message;
    }

    if (form.primaryIncomeType === "Other") {
      const otherIncomeError = validateRequired(
        form.primaryIncomeOther,
        "Income category",
      );
      if (otherIncomeError) validationErrors.primaryIncomeOther = otherIncomeError;
    }

    if (form.pincode && !/^\d{6}$/.test(form.pincode)) {
      validationErrors.pincode = "Pincode must be exactly 6 digits";
    }

    const validators: [string, string | null][] = [
      ["mobNumber", validateMobile(form.mobNumber, { required: true })],
      [
        "emergencyContact",
        validateMobile(form.emergencyContact, { required: true }),
      ],
      ["bankAccountNo", validateBankAccount(form.bankAccountNo)],
      ["bankIfsc", validateIfsc(form.bankIfsc)],
      [
        "monthlyIncome",
        validateAmount(form.monthlyIncome, { required: true, min: 0 }),
      ],
      [
        "householdSize",
        validateInteger(form.householdSize, {
          required: true,
          min: 1,
          max: 20,
        }),
      ],
    ];

    for (const [key, message] of validators) {
      if (message) validationErrors[key] = message;
    }

    Object.assign(validationErrors, validateDocuments(form.documents));
    return validationErrors;
  };

  const showErrors = (nextErrors: Record<string, string>) => {
    setErrors(nextErrors);
    setAddError(Object.values(nextErrors)[0] || null);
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
    if (savingRef.current) return;
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      showErrors(validationErrors);
      setStep("details");
      return;
    }

    setErrors({});
    setAddError(null);
    savingRef.current = true;
    setSaving(true);

    try {
      const randomNum = Math.floor(100 + Math.random() * 900);
      const randomLetter = String.fromCharCode(
        65 + Math.floor(Math.random() * 26),
      );
      const enrolmentId = `BEN-${randomNum}-${randomLetter}`;
      const composedAddress =
        [
          form.village,
          form.landmark,
          form.ward,
          form.block,
          form.district,
          form.state,
          form.pincode,
        ]
          .map((value) => (value || "").trim())
          .filter(Boolean)
          .join(", ") || null;

      const resolvedIncomeType =
        form.primaryIncomeType === "Other"
          ? form.primaryIncomeOther.trim() || "Other"
          : form.primaryIncomeType;
      const monthlyIncomeValue =
        form.monthlyIncome !== "" ? parseFloat(form.monthlyIncome) : null;

      const documentRows = serializeDocuments(
        applyBankAccountState(form.documents, hasBankDetails),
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
        name: form.name.trim(),
        gender: form.gender || null,
        dob: form.dob || null,
        mobNumber: form.mobNumber || null,
        emergencyContact: form.emergencyContact || null,
        caste: form.caste || null,
        religion: form.religion || null,
        address: composedAddress,
        landmark: form.landmark || null,
        state: form.state || null,
        district: form.district || null,
        block: form.block || null,
        ward: form.ward || null,
        village: form.village || null,
        householdSize: form.householdSize
          ? parseInt(form.householdSize, 10)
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
        tier: form.tier,
        aadhar: legacyDocumentValue("AADHAAR"),
        panCard: legacyDocumentValue("PAN"),
        voterId: legacyDocumentValue("VOTER_ID"),
        rationCard: legacyDocumentValue("RATION_CARD"),
        documents: documentRows,
        bankName: form.bankName || null,
        bankAccountNo: form.bankAccountNo || null,
        bankIfsc: form.bankIfsc || null,
        programId: form.programId,
      });

      if (response?.success === false) {
        throw new Error(response.error || "Failed to register participant");
      }

      const createdId = response?.data?.id;
      if (!createdId) {
        throw new Error("Participant was created, but no participant ID was returned.");
      }

      let photoUploadFailed = false;
      if (photo && canUploadPhoto) {
        setUploadingPhoto(true);
        try {
          const body = new FormData();
          body.append("photo", {
            uri: photo.uri,
            name: photo.fileName || `participant-photo-${Date.now()}.jpg`,
            type: photo.mimeType || "image/jpeg",
          } as unknown as Blob);
          const photoResponse = await api.upload<{ success?: boolean }>(
            `/api/beneficiaries/${createdId}/photo`,
            body,
          );
          if (photoResponse?.success === false) photoUploadFailed = true;
        } catch {
          photoUploadFailed = true;
        } finally {
          setUploadingPhoto(false);
        }
      }

      if (surveyPayload) {
        let surveySaved = true;
        try {
          const surveyResponse = await api.post<{
            success?: boolean;
            error?: string;
          }>(
            `/api/beneficiaries/${createdId}/resilience-surveys`,
            surveyPayload,
          );
          if (surveyResponse?.success === false) surveySaved = false;
        } catch {
          surveySaved = false;
        }

        if (surveySaved) {
          onNotify?.(`Registered new participant: ${form.name.trim()}`, "success");
        } else {
          onNotify?.(
            "Participant created, but KYR form could not be saved.",
            "error",
          );
        }
      } else {
        onNotify?.(
          `${form.name.trim()} saved. You can fill the KYR form later from their profile.`,
          "success",
        );
      }

      if (photoUploadFailed) {
        onNotify?.(
          "Participant saved, but the profile photo could not be uploaded. You can add it later from their profile.",
          "error",
        );
      }

      await onCreated?.();
      onClose();
    } catch (error) {
      const message = errorMessage(
        error,
        "Failed to add participant. Please try again.",
      );
      setAddError(message);
      onNotify?.(message, "error");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleCreateWithoutKyr = () => {
    if (savingRef.current) return;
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
    () => buildKyrProfilePrefill(form as unknown as Record<string, any>),
    [form],
  );

  const stepSubtitle =
    step === "details"
      ? "Step 1 of 2 — Basic details, documents and program assignment."
      : "Step 2 of 2 — Fill the KYR form for this household.";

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
        title="Add New Participant"
        subtitle={stepSubtitle}
        icon={step === "details" ? "person-add" : "assignment"}
        onClose={onClose}
        footer={footer}
      >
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
            style={[styles.stepText, step === "kyr" && styles.stepTextActive]}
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
              Basic details are required. Identity proofs and bank details are
              optional — select <Text style={{ fontWeight: "700" }}>Yes</Text>{" "}
              only for the documents the participant has.
            </Text>

            {canUploadPhoto ? (
              <View style={styles.photoBox}>
                <View style={styles.photoAvatar}>
                  {photo?.uri ? (
                    <Image
                      source={{ uri: photo.uri }}
                      style={styles.photoImage}
                    />
                  ) : (
                    <Text style={styles.photoInitial}>
                      {(form.name || "P").charAt(0).toUpperCase()}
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
                      <MaterialIcons
                        name="upload"
                        size={15}
                        color={EDU.primary}
                      />
                      <Text style={styles.photoButtonText}>Upload Photo</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      disabled={saving || uploadingPhoto}
                      onPress={() => void pickPhoto("camera")}
                      style={[styles.photoButton, styles.photoButtonPrimary]}
                    >
                      <MaterialIcons
                        name="photo-camera"
                        size={15}
                        color="#ffffff"
                      />
                      <Text
                        style={[
                          styles.photoButtonText,
                          { color: "#ffffff" },
                        ]}
                      >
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
              value={form.name}
              onChangeText={(value) =>
                updateField("name", toPersonNameInput(value))
              }
              placeholder="e.g. Joynal Abedin"
              maxLength={60}
              error={errors.name}
            />
            <WebDateField
              label="Date of Birth"
              required
              max={todayInput()}
              value={form.dob}
              onChange={(value) => updateField("dob", value)}
              error={errors.dob}
            />
            <WebSelectField
              label="Gender"
              required
              value={form.gender}
              options={[
                { value: "Male", label: "Male" },
                { value: "Female", label: "Female" },
                {
                  value: "Don't want to respond",
                  label: "Don't want to respond",
                },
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
              value={form.mobNumber}
              onChangeText={(value) =>
                updateField("mobNumber", toMobileInput(value))
              }
              keyboardType="phone-pad"
              maxLength={10}
              placeholder="e.g. 9988771122"
              hint="10 digits, numbers only (no +91)."
              error={errors.mobNumber}
            />
            <WebTextField
              label="Emergency Contact Number"
              required
              value={form.emergencyContact}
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
              value={form.caste}
              onChangeText={(value) => updateField("caste", value)}
              placeholder="e.g. General, SC, ST"
              maxLength={40}
              error={errors.caste}
            />
            <WebTextField
              label="Religion"
              required
              value={form.religion}
              onChangeText={(value) => updateField("religion", value)}
              placeholder="e.g. Islam, Hinduism"
              maxLength={40}
              error={errors.religion}
            />
            <WebSelectField
              label="State"
              required
              value={form.state}
              options={stateOptions}
              onChange={(value) => {
                setForm((previous) => ({
                  ...previous,
                  state: value,
                  district: "",
                }));
                setErrors((previous) => {
                  if (!previous.state && !previous.district) return previous;
                  const next = { ...previous };
                  delete next.state;
                  delete next.district;
                  return next;
                });
              }}
              placeholder="— Select State —"
              searchPlaceholder="Search states..."
              searchable
              presentation="inline"
              error={errors.state}
            />
            <WebSelectField
              label="District"
              required
              value={form.district}
              options={districtOptions}
              onChange={(value) => updateField("district", value)}
              placeholder={form.state ? "— Select District —" : "Select state first"}
              searchPlaceholder="Search districts..."
              emptyText="No districts found"
              disabled={!form.state}
              searchable
              presentation="inline"
              error={errors.district}
            />
            <WebTextField
              label="Block"
              required
              value={form.block}
              onChangeText={(value) => updateField("block", value)}
              placeholder="e.g. Kalgachia"
              maxLength={60}
              error={errors.block}
            />
            <WebTextField
              label="Ward / GP"
              required
              value={form.ward}
              onChangeText={(value) => updateField("ward", value)}
              placeholder="e.g. Ward 2"
              maxLength={40}
              error={errors.ward}
            />
            <WebTextField
              label="Pincode"
              value={form.pincode}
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
              value={form.village}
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
              presentation="inline"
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
              value={form.landmark}
              onChangeText={(value) => updateField("landmark", value)}
              placeholder="e.g. Near Kalgachia College"
              maxLength={120}
              error={errors.landmark}
            />
            <WebSelectField
              label="Primary Income Category"
              required
              value={form.primaryIncomeType}
              options={PRIMARY_INCOME_CATEGORIES.map((category) => ({
                value: category,
                label: category,
              }))}
              onChange={(value) => updateField("primaryIncomeType", value)}
              searchable={false}
              presentation="inline"
              error={errors.primaryIncomeType}
            />
            {form.primaryIncomeType === "Other" ? (
              <WebTextField
                label="Specify Income Category"
                required
                value={form.primaryIncomeOther}
                onChangeText={(value) =>
                  updateField("primaryIncomeOther", value)
                }
                placeholder="e.g. Fishing, Pension"
                maxLength={60}
                error={errors.primaryIncomeOther}
              />
            ) : null}
            <WebSelectField
              label="Socio-Economic Tier"
              required
              value={form.tier}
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
              value={form.monthlyIncome}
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
              value={form.householdSize}
              onChangeText={(value) =>
                updateField("householdSize", digitsOnly(value).slice(0, 2))
              }
              keyboardType="number-pad"
              maxLength={2}
              error={errors.householdSize}
            />

            <View style={styles.subsection}>
              <Text style={styles.subsectionTitle}>
                Identity Cards &amp; Documents
              </Text>
              <Text style={styles.subsectionHint}>
                Select Yes only for documents the participant has. When a
                document is available, enter its number and tick the support box
                if it needs correction. When it is not available, tick the
                support box if help is needed to obtain it.
              </Text>
              <BeneficiaryDocumentsFields
                documents={form.documents}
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
                value={form.bankName}
                onChangeText={(value) => updateField("bankName", value)}
                placeholder="e.g. State Bank of India"
              />
              <WebTextField
                label="Account Number"
                value={form.bankAccountNo}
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
                value={form.bankIfsc}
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
                onPress={() =>
                  updateBankSupport(!Boolean(bankSupportType))
                }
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
                value={form.programId}
                options={programOptions}
                onChange={(value) => updateField("programId", value)}
                placeholder="— Select a program —"
                searchPlaceholder="Search programs..."
                emptyText="No programs found"
                searchable
                presentation="inline"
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
