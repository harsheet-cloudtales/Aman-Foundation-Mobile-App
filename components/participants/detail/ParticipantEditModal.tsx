import { BeneficiaryDocumentsFields } from "@/components/education/student-detail/BeneficiaryDocumentsFields";
import { EDU } from "@/components/education/educationTheme";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  WebDateField,
  WebReadOnlyField,
  WebSelectField,
  WebTextField,
} from "@/components/ui/FormFields";
import { ErrorNotice } from "@/components/ui/kit";
import { WebModal } from "@/components/ui/WebModal";
import { api } from "@/lib/api";
import {
  applyBankAccountState,
  buildDocumentsState,
  DOCUMENT_SUPPORT_TYPES,
  serializeDocuments,
  validateDocuments,
} from "@/lib/beneficiaryDocuments";
import { errorMessage, todayInput } from "@/lib/format";
import {
  isKnownIncomeCategory,
  PRIMARY_INCOME_CATEGORIES,
} from "@/lib/incomeCategories";
import {
  getDistrictsForState,
  INDIA_STATES,
  withCurrentOption,
} from "@/lib/indiaLocations";
import {
  participantsApi,
  type LivelihoodProgramSummary,
} from "@/lib/services/participants";
import {
  digitsOnly,
  firstError,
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
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type EditTab = "Personal" | "IDBank" | "Family" | "Livestock" | "Programs";
type ToastTone = "success" | "error" | "info";

interface PersonalForm {
  name: string;
  dob: string;
  gender: string;
  mobNumber: string;
  emergencyContact: string;
  caste: string;
  religion: string;
  stateName: string;
  district: string;
  block: string;
  ward: string;
  village: string;
  pincode: string;
  landmark: string;
  householdSize: string;
  primaryIncomeType: string;
  primaryIncomeOther: string;
  monthlyIncome: string;
  tier: string;
}

interface FamilyRow {
  name: string;
  relation: string;
  dob: string;
  contactInfo: string;
}

interface LivestockRow {
  tagNumber: string;
  animalType: string;
  breed: string;
  ageMonths: string;
  healthStatus: string;
}

const EDIT_TABS: { key: EditTab; label: string }[] = [
  { key: "Personal", label: "Personal & Income" },
  { key: "IDBank", label: "IDs & Bank Details" },
  { key: "Family", label: "Family Registry" },
  { key: "Livestock", label: "Livestock Inventory" },
  { key: "Programs", label: "Programs" },
];

const GENDER_OPTIONS = [
  { value: "", label: "— Select —" },
  { value: "Male", label: "Male" },
  { value: "Female", label: "Female" },
  { value: "Don't want to respond", label: "Don't want to respond" },
  { value: "Others", label: "Others" },
];

const INCOME_CATEGORY_OPTIONS = [
  { value: "", label: "— Select —" },
  ...PRIMARY_INCOME_CATEGORIES.map((category) => ({
    value: category,
    label: category,
  })),
];

const TIER_OPTIONS = [
  { value: "Tier 1", label: "Tier 1 (Lowest Income)" },
  { value: "Tier 2", label: "Tier 2 (Marginal Income)" },
  { value: "Tier 3", label: "Tier 3 (Developing)" },
];

const HEALTH_OPTIONS = ["Healthy", "Needs Check", "Sick", "Vaccinated"].map(
  (status) => ({ value: status, label: status }),
);

const PROGRAM_GROUPS: { category: string; label: string }[] = [
  { category: "FARM", label: "Farm Programs" },
  { category: "NON_FARM", label: "Non-Farm Programs" },
  { category: "MIXED", label: "Integrated Programs" },
];

function emptyPersonal(beneficiary: Record<string, any>): PersonalForm {
  return {
    name: beneficiary.name || "",
    dob: beneficiary.dob ? String(beneficiary.dob).split("T")[0] : "",
    gender: beneficiary.gender || "",
    mobNumber: toMobileInput(beneficiary.mobNumber || ""),
    emergencyContact: toMobileInput(beneficiary.emergencyContact || ""),
    caste: beneficiary.caste || "",
    religion: beneficiary.religion || "",
    stateName: "",
    district: beneficiary.district || "",
    block: beneficiary.block || "",
    ward: beneficiary.ward || "",
    village: beneficiary.village || "",
    pincode: "",
    landmark: beneficiary.landmark || "",
    householdSize: String(beneficiary.householdSize || 4),
    primaryIncomeType: "",
    primaryIncomeOther: "",
    monthlyIncome:
      beneficiary.monthlyIncome !== null &&
      beneficiary.monthlyIncome !== undefined
        ? String(beneficiary.monthlyIncome)
        : "",
    tier: beneficiary.tier || "Tier 2",
  };
}

function buildAssignments(beneficiary: Record<string, any>) {
  const assignments: Record<string, string[]> = {};
  (beneficiary.livelihoodDetails || []).forEach((detail: any) => {
    if (!detail.programId) return;
    if (!assignments[detail.programId]) assignments[detail.programId] = [];
    assignments[detail.programId].push(detail.id);
  });
  return assignments;
}

/**
 * Mobile port of the Edit Master Participant Profile modal in
 * aman_foundation/src/app/participants/[id]/page.js. It edits the same five
 * sections and applies program changes through the assignment endpoints after
 * the main PATCH succeeds.
 */
export function ParticipantEditModal({
  visible,
  beneficiary,
  programs,
  initialTab = "Personal",
  onClose,
  onSaved,
  onNotify,
}: {
  visible: boolean;
  beneficiary: Record<string, any>;
  programs: LivelihoodProgramSummary[];
  initialTab?: EditTab;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
  onNotify?: (message: string, tone?: ToastTone) => void;
}) {
  const [editTab, setEditTab] = useState<EditTab>("Personal");
  const [personal, setPersonal] = useState<PersonalForm>(() =>
    emptyPersonal(beneficiary),
  );
  const [originalAddress, setOriginalAddress] = useState("");
  const [documents, setDocuments] = useState<Record<string, any>>(() =>
    buildDocumentsState(beneficiary.documents, beneficiary),
  );
  const [bankName, setBankName] = useState("");
  const [bankAccountNo, setBankAccountNo] = useState("");
  const [bankIfsc, setBankIfsc] = useState("");
  const [familyMembers, setFamilyMembers] = useState<FamilyRow[]>([]);
  const [livestock, setLivestock] = useState<LivestockRow[]>([]);
  const [selectedProgramIds, setSelectedProgramIds] = useState<string[]>([]);
  const [originalAssignments, setOriginalAssignments] = useState<
    Record<string, string[]>
  >({});
  const [programSearch, setProgramSearch] = useState("");

  const [villages, setVillages] = useState<string[]>([]);
  const [villagesLoading, setVillagesLoading] = useState(false);
  const [villagesLoadError, setVillagesLoadError] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingRemove, setPendingRemove] = useState<{
    kind: "family" | "livestock";
    index: number;
  } | null>(null);

  const savingRef = useRef(false);

  useEffect(() => {
    if (!visible) return;

    let cancelled = false;
    const base = emptyPersonal(beneficiary);
    const addressText = String(beneficiary.address || "").trim();
    const pinMatch = /(?:^|,\s*)(\d{6})\s*$/.exec(addressText);
    base.pincode = pinMatch ? pinMatch[1] : "";

    const loadedIncomeType = beneficiary.primaryIncomeType || "";
    if (loadedIncomeType && !isKnownIncomeCategory(loadedIncomeType)) {
      base.primaryIncomeType = "Other";
      base.primaryIncomeOther = loadedIncomeType;
    } else {
      base.primaryIncomeType = loadedIncomeType;
      base.primaryIncomeOther = "";
    }

    setEditTab(initialTab);
    setPersonal(base);
    setOriginalAddress(beneficiary.address || "");
    setDocuments(
      buildDocumentsState(beneficiary.documents, beneficiary),
    );
    setBankName(beneficiary.bankName || "");
    setBankAccountNo(toBankAccountInput(beneficiary.bankAccountNo || ""));
    setBankIfsc(toIfscInput(beneficiary.bankIfsc || ""));

    const assignments = buildAssignments(beneficiary);
    setOriginalAssignments(assignments);
    setSelectedProgramIds(Object.keys(assignments));

    setFamilyMembers(
      (beneficiary.familyMembers || []).map((member: any) => ({
        name: member.name || "",
        relation: member.relation || "",
        dob: member.dob ? String(member.dob).split("T")[0] : "",
        contactInfo: toMobileInput(member.contactInfo || ""),
      })),
    );

    setLivestock(
      (beneficiary.livestock || []).map((animal: any) => ({
        tagNumber: animal.tagNumber || "",
        animalType: animal.animalType || "Goat",
        breed: animal.breed || "",
        ageMonths:
          animal.ageMonths !== null && animal.ageMonths !== undefined
            ? String(animal.ageMonths)
            : "",
        healthStatus: animal.healthStatus || "Healthy",
      })),
    );

    setProgramSearch("");
    setFieldErrors({});
    setFormError(null);
    setPendingRemove(null);
    savingRef.current = false;
    setSaving(false);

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

    return () => {
      cancelled = true;
    };
  }, [visible, beneficiary, initialTab]);

  const clearError = (key: string) => {
    setFieldErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
    if (formError) setFormError(null);
  };

  const updatePersonal = (key: keyof PersonalForm, value: string) => {
    setPersonal((previous) => ({ ...previous, [key]: value }));
    clearError(key);
  };

  const updateDocument = (type: string, patch: Record<string, any>) => {
    setDocuments((previous) => ({
      ...previous,
      [type]: { ...previous[type], ...patch },
    }));
    clearError(type);
  };

  const hasBankDetails = Boolean(
    bankName.trim() || bankAccountNo.trim() || bankIfsc.trim(),
  );
  const bankSupportType = documents.BANK_ACCOUNT?.supportType || null;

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
        personal.stateName,
      ).map((state) => ({ value: state, label: state })),
    [personal.stateName],
  );
  const districtOptions = useMemo(
    () =>
      withCurrentOption(
        getDistrictsForState(personal.stateName),
        personal.district,
      ).map((district) => ({ value: district, label: district })),
    [personal.stateName, personal.district],
  );
  const villageOptions = useMemo(() => {
    const options = villages.map((name) => ({ value: name, label: name }));
    if (personal.village && !villages.includes(personal.village)) {
      options.unshift({
        value: personal.village,
        label: `${personal.village} (current value — not in Village Assessments)`,
      });
    }
    return options;
  }, [villages, personal.village]);

  const parsedMonthlyIncome = parseFloat(personal.monthlyIncome);
  const annualIncome = Number.isFinite(parsedMonthlyIncome)
    ? parsedMonthlyIncome * 12
    : "";

  const addFamilyMemberRow = () => {
    setFamilyMembers((previous) => [
      ...previous,
      { name: "", relation: "Spouse", dob: "", contactInfo: "" },
    ]);
  };

  const updateFamilyMember = (
    index: number,
    key: keyof FamilyRow,
    value: string,
  ) => {
    setFamilyMembers((previous) =>
      previous.map((member, memberIndex) =>
        memberIndex === index ? { ...member, [key]: value } : member,
      ),
    );
    clearError(`family-${index}-${key}`);
  };

  const addLivestockRow = () => {
    setLivestock((previous) => [
      ...previous,
      {
        tagNumber: "",
        animalType: "Goat",
        breed: "",
        ageMonths: "",
        healthStatus: "Healthy",
      },
    ]);
  };

  const updateLivestockRow = (
    index: number,
    key: keyof LivestockRow,
    value: string,
  ) => {
    setLivestock((previous) =>
      previous.map((animal, animalIndex) =>
        animalIndex === index ? { ...animal, [key]: value } : animal,
      ),
    );
    clearError(`livestock-${index}-${key}`);
  };

  const confirmPendingRemove = () => {
    if (!pendingRemove) return;
    if (pendingRemove.kind === "family") {
      setFamilyMembers((previous) =>
        previous.filter((_, index) => index !== pendingRemove.index),
      );
    } else {
      setLivestock((previous) =>
        previous.filter((_, index) => index !== pendingRemove.index),
      );
    }
    setPendingRemove(null);
  };

  const toggleProgram = (programId: string) => {
    setSelectedProgramIds((previous) =>
      previous.includes(programId)
        ? previous.filter((id) => id !== programId)
        : [...previous, programId],
    );
  };

  const handleSave = async () => {
    if (savingRef.current) return;

    const nextErrors: Record<string, string> = {};
    const add = (key: string, message: string | null) => {
      if (message) nextErrors[key] = message;
    };

    add("name", validatePersonName(personal.name, { required: true }));
    add(
      "dob",
      personal.dob
        ? validateDateNotFuture(personal.dob, { label: "Date of birth" })
        : null,
    );
    add("mobNumber", validateMobile(personal.mobNumber));
    add("emergencyContact", validateMobile(personal.emergencyContact));
    add("bankAccountNo", validateBankAccount(bankAccountNo));
    add("bankIfsc", validateIfsc(bankIfsc));
    add(
      "monthlyIncome",
      validateAmount(personal.monthlyIncome, { min: 0 }),
    );
    add(
      "householdSize",
      validateInteger(personal.householdSize, { min: 1, max: 20 }),
    );
    add("village", validateRequired(personal.village, "Village"));
    if (personal.pincode && !/^\d{6}$/.test(personal.pincode)) {
      nextErrors.pincode = "Pincode must be exactly 6 digits";
    }

    familyMembers.forEach((member, index) => {
      if (!member.name.trim()) return;
      add(
        `family-${index}-name`,
        validatePersonName(member.name, { required: true }),
      );
      add(
        `family-${index}-relation`,
        validateRequired(member.relation, "Relation"),
      );
      add(
        `family-${index}-contactInfo`,
        validateMobile(member.contactInfo),
      );
    });

    livestock.forEach((animal, index) => {
      if (!animal.animalType.trim()) return;
      add(
        `livestock-${index}-animalType`,
        validateRequired(animal.animalType, "Animal type"),
      );
    });

    const documentErrors = validateDocuments(documents);
    Object.assign(nextErrors, documentErrors);
    const documentErrorMessage = firstError(Object.values(documentErrors));
    const firstErrorEntry = Object.entries(nextErrors).find(
      ([, message]) => Boolean(message),
    );
    const validationMessage = firstErrorEntry?.[1] || null;

    if (documentErrorMessage) {
      setFieldErrors(nextErrors);
      setEditTab("IDBank");
      setFormError(documentErrorMessage);
      onNotify?.(documentErrorMessage, "error");
      return;
    }

    if (validationMessage) {
      setFieldErrors(nextErrors);
      setFormError(validationMessage);
      if (firstErrorEntry?.[0].startsWith("family-")) setEditTab("Family");
      else if (firstErrorEntry?.[0].startsWith("livestock-")) {
        setEditTab("Livestock");
      }
      onNotify?.(validationMessage, "error");
      return;
    }

    setFieldErrors({});
    setFormError(null);
    savingRef.current = true;
    setSaving(true);

    try {
      const activeMembers = familyMembers.filter(
        (member) => member.name.trim() !== "",
      );
      const activeLivestock = livestock.filter(
        (animal) => animal.animalType.trim() !== "",
      );

      const resolvedIncomeType =
        personal.primaryIncomeType === "Other"
          ? personal.primaryIncomeOther.trim() || "Other"
          : personal.primaryIncomeType;
      const monthlyIncomeValue =
        personal.monthlyIncome !== ""
          ? parseFloat(personal.monthlyIncome)
          : null;

      const documentRows = serializeDocuments(
        applyBankAccountState(documents, hasBankDetails),
      );
      const documentMap = new Map(
        documentRows.map((document: any) => [document.type, document]),
      );
      const legacyDocumentValue = (type: string) => {
        const document = documentMap.get(type) as any;
        return document?.hasDocument ? document.identifier || null : null;
      };

      const payload = {
        name: personal.name,
        dob: personal.dob || null,
        mobNumber: personal.mobNumber,
        emergencyContact: personal.emergencyContact,
        gender: personal.gender,
        caste: personal.caste,
        religion: personal.religion,
        address:
          [
            personal.village,
            personal.landmark,
            personal.ward,
            personal.block,
            personal.district,
            personal.stateName,
            personal.pincode,
          ]
            .map((value) => (value || "").trim())
            .filter(Boolean)
            .join(", ") || originalAddress,
        landmark: personal.landmark,
        state: personal.stateName,
        district: personal.district,
        block: personal.block,
        ward: personal.ward,
        village: personal.village,
        householdSize: parseInt(personal.householdSize, 10),
        primaryIncomeType: resolvedIncomeType || null,
        annualIncome:
          monthlyIncomeValue !== null &&
          Number.isFinite(monthlyIncomeValue)
            ? monthlyIncomeValue * 12
            : null,
        monthlyIncome:
          monthlyIncomeValue !== null &&
          Number.isFinite(monthlyIncomeValue)
            ? monthlyIncomeValue
            : null,
        tier: personal.tier,
        aadhar: legacyDocumentValue("AADHAAR"),
        panCard: legacyDocumentValue("PAN"),
        voterId: legacyDocumentValue("VOTER_ID"),
        rationCard: legacyDocumentValue("RATION_CARD"),
        documents: documentRows,
        bankName,
        bankAccountNo,
        bankIfsc,
        familyMembers: activeMembers,
        livestock: activeLivestock,
      };

      const response = await participantsApi.update(beneficiary.id, payload);
      if (response?.success === false) {
        throw new Error(response.error || "Failed to update profile");
      }

      const toAdd = selectedProgramIds.filter(
        (programId) => !originalAssignments[programId],
      );
      const toRemove = Object.entries(originalAssignments).filter(
        ([programId]) => !selectedProgramIds.includes(programId),
      );

      const assignmentErrors: string[] = [];
      for (const programId of toAdd) {
        try {
          await api.post(
            `/api/livelihood/programs/${encodeURIComponent(programId)}/assignments`,
            { beneficiaryId: beneficiary.id, attributes: {} },
          );
        } catch (err) {
          assignmentErrors.push(errorMessage(err, "Assignment failed"));
        }
      }
      for (const [programId, assignmentIds] of toRemove) {
        for (const assignmentId of assignmentIds) {
          try {
            await api.del(
              `/api/livelihood/programs/${encodeURIComponent(programId)}/assignments/${encodeURIComponent(assignmentId)}`,
            );
          } catch (err) {
            assignmentErrors.push(errorMessage(err, "Removal failed"));
          }
        }
      }

      await onSaved?.();
      onNotify?.(
        assignmentErrors.length > 0
          ? `Profile updated, but ${assignmentErrors.length} program assignment change${assignmentErrors.length === 1 ? "" : "s"} could not be applied.`
          : "Profile updated",
        assignmentErrors.length > 0 ? "error" : "success",
      );
      onClose();
    } catch (err) {
      const message = errorMessage(err, "Failed to update profile");
      setFormError(message);
      onNotify?.(message, "error");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const filteredPrograms = (category: string) => {
    const query = programSearch.trim().toLowerCase();
    return programs.filter(
      (program) =>
        program.category === category &&
        (!query || String(program.name || "").toLowerCase().includes(query)),
    );
  };

  const tabBar = (
    <View style={styles.tabBarWrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabBar}
      >
        {EDIT_TABS.map((tab) => {
          const active = editTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              activeOpacity={0.75}
              onPress={() => setEditTab(tab.key)}
              style={[styles.tabButton, active && styles.tabButtonActive]}
            >
              <Text
                numberOfLines={1}
                style={[styles.tabText, active && styles.tabTextActive]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  const footer = (
    <View style={styles.footerRow}>
      <TouchableOpacity
        disabled={saving}
        onPress={onClose}
        style={[styles.footerButton, styles.footerCloseButton]}
      >
        <Text style={styles.footerCloseText}>Close</Text>
      </TouchableOpacity>
      <TouchableOpacity
        disabled={saving}
        onPress={() => void handleSave()}
        style={[
          styles.footerButton,
          styles.footerSaveButton,
          saving && { opacity: 0.55 },
        ]}
      >
        {saving ? (
          <ActivityIndicator size="small" color="#ffffff" />
        ) : null}
        <Text style={styles.footerSaveText}>
          {saving ? "Saving..." : "Save Profile Updates"}
        </Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <>
      <WebModal
        visible={visible}
        title="Edit Master Participant Profile"
        subtitle="Update demographic info, bank accounts, identities, and nested items."
        icon="edit"
        onClose={onClose}
        top={tabBar}
        footer={footer}
      >
        {formError ? (
          <View style={{ marginBottom: 12 }}>
            <ErrorNotice message={formError} />
          </View>
        ) : null}

        {editTab === "Personal" ? (
          <>
            <WebTextField
              label="Full Name"
              required
              value={personal.name}
              onChangeText={(value) =>
                updatePersonal("name", toPersonNameInput(value))
              }
              maxLength={60}
              error={fieldErrors.name}
            />
            <WebDateField
              label="DOB"
              max={todayInput()}
              value={personal.dob}
              onChange={(value) => updatePersonal("dob", value)}
              error={fieldErrors.dob}
            />
            <WebSelectField
              label="Gender"
              value={personal.gender}
              options={GENDER_OPTIONS}
              onChange={(value) => updatePersonal("gender", value)}
              placeholder="— Select —"
              searchable={false}
              presentation="inline"
            />
            <WebTextField
              label="Mobile Number"
              value={personal.mobNumber}
              onChangeText={(value) =>
                updatePersonal("mobNumber", toMobileInput(value))
              }
              keyboardType="phone-pad"
              maxLength={10}
              error={fieldErrors.mobNumber}
            />
            <WebTextField
              label="Emergency Contact Number"
              value={personal.emergencyContact}
              onChangeText={(value) =>
                updatePersonal("emergencyContact", toMobileInput(value))
              }
              keyboardType="phone-pad"
              maxLength={10}
              error={fieldErrors.emergencyContact}
            />
            <WebTextField
              label="Caste"
              value={personal.caste}
              onChangeText={(value) => updatePersonal("caste", value)}
              placeholder="e.g. General, OBC, SC, ST"
            />
            <WebTextField
              label="Religion"
              value={personal.religion}
              onChangeText={(value) => updatePersonal("religion", value)}
              placeholder="e.g. Hinduism, Islam"
            />
            <WebSelectField
              label="Primary Income Category"
              value={personal.primaryIncomeType}
              options={INCOME_CATEGORY_OPTIONS}
              onChange={(value) =>
                updatePersonal("primaryIncomeType", value)
              }
              placeholder="— Select —"
              searchable={false}
              presentation="inline"
            />
            {personal.primaryIncomeType === "Other" ? (
              <WebTextField
                label="Specify Income Category"
                value={personal.primaryIncomeOther}
                onChangeText={(value) =>
                  updatePersonal("primaryIncomeOther", value)
                }
                placeholder="e.g. Fishing, Pension"
              />
            ) : null}
            <WebTextField
              label="Monthly Income (₹)"
              value={personal.monthlyIncome}
              onChangeText={(value) =>
                updatePersonal("monthlyIncome", value)
              }
              keyboardType="decimal-pad"
              error={fieldErrors.monthlyIncome}
            />
            <WebTextField
              label="Annual Income (₹) — Auto-calculated"
              value={annualIncome === "" ? "" : String(annualIncome)}
              editable={false}
              placeholder="Calculated from monthly income"
            />
            <WebTextField
              label="Household Size"
              value={personal.householdSize}
              onChangeText={(value) =>
                updatePersonal(
                  "householdSize",
                  digitsOnly(value).slice(0, 2),
                )
              }
              keyboardType="number-pad"
              maxLength={2}
              error={fieldErrors.householdSize}
            />
            <WebSelectField
              label="Socio-Economic Tier"
              value={personal.tier}
              options={TIER_OPTIONS}
              onChange={(value) => updatePersonal("tier", value)}
              searchable={false}
              presentation="inline"
            />

            <View style={styles.addressSection}>
              <Text style={styles.sectionHeading}>Address / Location</Text>

              <WebSelectField
                label="State"
                value={personal.stateName}
                options={stateOptions}
                onChange={(value) => {
                  setPersonal((previous) => ({
                    ...previous,
                    stateName: value,
                    district: "",
                  }));
                  clearError("stateName");
                  clearError("district");
                }}
                placeholder="— Select State —"
                searchPlaceholder="Search states..."
                searchable
                presentation="inline"
              />
              <WebSelectField
                label="District"
                value={personal.district}
                options={districtOptions}
                onChange={(value) => updatePersonal("district", value)}
                placeholder={
                  personal.stateName ? "— Select District —" : "Select state first"
                }
                searchPlaceholder="Search districts..."
                disabled={!personal.stateName}
                searchable
                presentation="inline"
              />
              <WebTextField
                label="Block"
                value={personal.block}
                onChangeText={(value) => updatePersonal("block", value)}
                placeholder="Block"
              />
              <WebTextField
                label="Ward / GP"
                value={personal.ward}
                onChangeText={(value) => updatePersonal("ward", value)}
                placeholder="Ward / GP"
              />
              <WebSelectField
                label="Village"
                required
                value={personal.village}
                options={villageOptions}
                onChange={(value) => updatePersonal("village", value)}
                placeholder={
                  villagesLoading
                    ? "Loading villages..."
                    : villageOptions.length === 0
                      ? "No assessed villages available"
                      : "— Select Village —"
                }
                searchPlaceholder="Search villages..."
                emptyText="No assessed village found"
                disabled={villagesLoading || villageOptions.length === 0}
                searchable
                presentation="inline"
                hint={
                  villagesLoadError
                    ? villagesLoadError
                    : villages.length === 0 && !villagesLoading
                      ? "Villages come from Village Assessments."
                      : undefined
                }
                error={fieldErrors.village}
              />
              <WebTextField
                label="Nearby Landmark"
                value={personal.landmark}
                onChangeText={(value) => updatePersonal("landmark", value)}
                placeholder="Nearby Landmark"
              />
              <WebTextField
                label="Pincode"
                value={personal.pincode}
                onChangeText={(value) =>
                  updatePersonal("pincode", digitsOnly(value).slice(0, 6))
                }
                keyboardType="number-pad"
                maxLength={6}
                hint="6-digit PIN code"
                error={fieldErrors.pincode}
              />
            </View>
          </>
        ) : null}

        {editTab === "IDBank" ? (
          <>
            <Text style={styles.sectionHeading}>
              Identity Cards &amp; Documents
            </Text>
            <Text style={styles.sectionHint}>
              Select Yes only for documents the participant has. Add the document
              number and tick the support box when correction help is needed.
              When the document is not available, tick the support box if help is
              needed to obtain it.
            </Text>
            <BeneficiaryDocumentsFields
              documents={documents}
              onUpdate={updateDocument}
              errors={fieldErrors}
            />

            <View style={styles.divider} />

            <Text style={styles.sectionHeading}>Bank Details</Text>
            <Text style={styles.sectionHint}>
              Optional. Leave blank if the participant does not have a bank
              account.
            </Text>
            <WebTextField
              label="Bank Name"
              value={bankName}
              onChangeText={(value) => {
                setBankName(value);
                clearError("bankName");
              }}
              placeholder="e.g. State Bank of India"
            />
            <WebTextField
              label="Account Number"
              value={bankAccountNo}
              onChangeText={(value) => {
                setBankAccountNo(toBankAccountInput(value));
                clearError("bankAccountNo");
              }}
              keyboardType="number-pad"
              maxLength={18}
              error={fieldErrors.bankAccountNo}
            />
            <WebTextField
              label="IFSC Code"
              value={bankIfsc}
              onChangeText={(value) => {
                setBankIfsc(toIfscInput(value));
                clearError("bankIfsc");
              }}
              maxLength={11}
              autoCapitalize="characters"
              placeholder="SBIN000XXXX"
              error={fieldErrors.bankIfsc}
            />
            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.supportRow}
              onPress={() => updateBankSupport(!Boolean(bankSupportType))}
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
          </>
        ) : null}

        {editTab === "Family" ? (
          <>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionHeading, { marginBottom: 0 }]}>
                Family Members List
              </Text>
              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.smallActionButton}
                onPress={addFamilyMemberRow}
              >
                <Text style={styles.smallActionText}>+ Add Member</Text>
              </TouchableOpacity>
            </View>

            <View style={{ gap: 10, marginTop: 12 }}>
              {familyMembers.map((member, index) => (
                <View key={index} style={styles.rowCard}>
                  <View style={styles.rowCardHeader}>
                    <Text style={styles.rowCardTitle}>Member {index + 1}</Text>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() =>
                        setPendingRemove({ kind: "family", index })
                      }
                      style={styles.rowRemoveButton}
                      accessibilityLabel={`Remove family member ${index + 1}`}
                    >
                      <MaterialIcons
                        name="delete"
                        size={17}
                        color={EDU.error}
                      />
                    </TouchableOpacity>
                  </View>
                  <WebTextField
                    compact
                    label="Full Name"
                    required
                    value={member.name}
                    onChangeText={(value) =>
                      updateFamilyMember(
                        index,
                        "name",
                        toPersonNameInput(value),
                      )
                    }
                    maxLength={60}
                    error={fieldErrors[`family-${index}-name`]}
                  />
                  <WebTextField
                    compact
                    label="Relation"
                    required
                    value={member.relation}
                    onChangeText={(value) =>
                      updateFamilyMember(index, "relation", value)
                    }
                    error={fieldErrors[`family-${index}-relation`]}
                  />
                  <WebDateField
                    compact
                    label="DOB"
                    max={todayInput()}
                    value={member.dob}
                    onChange={(value) =>
                      updateFamilyMember(index, "dob", value)
                    }
                  />
                  <WebTextField
                    compact
                    label="Contact Mobile"
                    value={member.contactInfo}
                    onChangeText={(value) =>
                      updateFamilyMember(
                        index,
                        "contactInfo",
                        toMobileInput(value),
                      )
                    }
                    keyboardType="phone-pad"
                    maxLength={10}
                    error={fieldErrors[`family-${index}-contactInfo`]}
                  />
                </View>
              ))}
              {familyMembers.length === 0 ? (
                <Text style={styles.emptyText}>
                  No family members registered. Click &quot;+ Add Member&quot;
                  above.
                </Text>
              ) : null}
            </View>
          </>
        ) : null}

        {editTab === "Livestock" ? (
          <>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionHeading, { marginBottom: 0 }]}>
                Livestock Assets Directory
              </Text>
              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.smallActionButton}
                onPress={addLivestockRow}
              >
                <Text style={styles.smallActionText}>
                  + Add Animal Asset
                </Text>
              </TouchableOpacity>
            </View>

            <View style={{ gap: 10, marginTop: 12 }}>
              {livestock.map((animal, index) => (
                <View key={index} style={styles.rowCard}>
                  <View style={styles.rowCardHeader}>
                    <Text style={styles.rowCardTitle}>Animal {index + 1}</Text>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() =>
                        setPendingRemove({ kind: "livestock", index })
                      }
                      style={styles.rowRemoveButton}
                      accessibilityLabel={`Remove livestock ${index + 1}`}
                    >
                      <MaterialIcons
                        name="delete"
                        size={17}
                        color={EDU.error}
                      />
                    </TouchableOpacity>
                  </View>
                  <WebReadOnlyField
                    label="Animal ID (Auto-generated)"
                    value={animal.tagNumber || "Generated on save"}
                  />
                  <WebTextField
                    compact
                    label="Animal Type"
                    required
                    value={animal.animalType}
                    onChangeText={(value) =>
                      updateLivestockRow(index, "animalType", value)
                    }
                    error={fieldErrors[`livestock-${index}-animalType`]}
                  />
                  <WebTextField
                    compact
                    label="Breed Name"
                    value={animal.breed}
                    onChangeText={(value) =>
                      updateLivestockRow(index, "breed", value)
                    }
                  />
                  <WebTextField
                    compact
                    label="Age (Months)"
                    value={animal.ageMonths}
                    onChangeText={(value) =>
                      updateLivestockRow(
                        index,
                        "ageMonths",
                        digitsOnly(value).slice(0, 3),
                      )
                    }
                    keyboardType="number-pad"
                    maxLength={3}
                  />
                  <WebSelectField
                    compact
                    label="Health Status"
                    value={animal.healthStatus}
                    options={HEALTH_OPTIONS}
                    onChange={(value) =>
                      updateLivestockRow(index, "healthStatus", value)
                    }
                    searchable={false}
                    presentation="inline"
                  />
                </View>
              ))}
              {livestock.length === 0 ? (
                <Text style={styles.emptyText}>
                  No livestock registered. Click &quot;+ Add Animal Asset&quot;
                  above.
                </Text>
              ) : null}
            </View>
          </>
        ) : null}

        {editTab === "Programs" ? (
          <>
            <WebTextField
              label="Filter Programs"
              value={programSearch}
              onChangeText={setProgramSearch}
              placeholder="Search programs by name..."
              autoCapitalize="none"
            />

            {PROGRAM_GROUPS.map((group) => {
              const groupPrograms = filteredPrograms(group.category);
              if (groupPrograms.length === 0) return null;
              return (
                <View key={group.category} style={styles.programGroup}>
                  <Text style={styles.programGroupTitle}>{group.label}</Text>
                  <View style={{ gap: 2 }}>
                    {groupPrograms.map((program) => {
                      const checked = selectedProgramIds.includes(program.id);
                      return (
                        <TouchableOpacity
                          key={program.id}
                          activeOpacity={0.75}
                          style={styles.programRow}
                          onPress={() => toggleProgram(program.id)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked }}
                        >
                          <MaterialIcons
                            name={
                              checked
                                ? "check-box"
                                : "check-box-outline-blank"
                            }
                            size={21}
                            color={checked ? EDU.primary : EDU.outline}
                          />
                          <Text style={styles.programName}>{program.name}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              );
            })}

            {programs.length === 0 ? (
              <Text style={styles.emptyText}>
                No livelihood programs available.
              </Text>
            ) : null}
            {programs.length > 0 && programSearch.trim() ? (
              <Text style={styles.searchNote}>
                Showing programs matching &quot;{programSearch.trim()}&quot;.
              </Text>
            ) : null}

            <View style={styles.programNote}>
              <Text style={styles.programNoteText}>
                Program assignments are applied when you click &quot;Save
                Profile Updates&quot;.
              </Text>
            </View>
          </>
        ) : null}
      </WebModal>

      <ConfirmDialog
        visible={Boolean(pendingRemove)}
        title={
          pendingRemove?.kind === "family"
            ? "Remove Family Member"
            : "Remove Livestock Asset"
        }
        message={
          pendingRemove?.kind === "family"
            ? "Remove this family member from the household registry?"
            : "Remove this animal from the participant's livestock inventory?"
        }
        confirmText="Remove"
        onClose={() => setPendingRemove(null)}
        onConfirm={confirmPendingRemove}
      />
    </>
  );
}

const styles = StyleSheet.create({
  tabBarWrap: {
    borderBottomWidth: 1,
    borderBottomColor: EDU.surfaceContainerHigh,
    backgroundColor: EDU.surfaceContainerLowest,
  },
  tabBar: {
    paddingHorizontal: 12,
    gap: 2,
  },
  tabButton: {
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabButtonActive: { borderBottomColor: EDU.primary },
  tabText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.45,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  tabTextActive: { color: EDU.primary },
  sectionHeading: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 0.45,
    textTransform: "uppercase",
    color: EDU.primary,
    marginBottom: 8,
  },
  sectionHint: {
    fontSize: 10.5,
    lineHeight: 15,
    color: EDU.onSurfaceVariant,
    marginBottom: 10,
  },
  addressSection: {
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainerHigh,
  },
  divider: {
    height: 1,
    backgroundColor: EDU.surfaceContainerHigh,
    marginVertical: 16,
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
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  smallActionButton: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(0,104,87,0.2)",
    backgroundColor: "rgba(0,104,87,0.08)",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  smallActionText: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.45,
    textTransform: "uppercase",
    color: EDU.primary,
  },
  rowCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: EDU.surfaceContainerHigh,
    backgroundColor: "rgba(243,244,245,0.35)",
    padding: 12,
  },
  rowCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  rowCardTitle: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  rowRemoveButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "rgba(255,218,214,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    textAlign: "center",
    paddingVertical: 18,
    fontSize: 12.5,
    lineHeight: 18,
    fontStyle: "italic",
    color: EDU.onSurfaceVariant,
  },
  programGroup: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    backgroundColor: "rgba(243,244,245,0.35)",
    padding: 12,
    marginBottom: 12,
  },
  programGroupTitle: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 0.45,
    textTransform: "uppercase",
    color: EDU.onSurface,
    marginBottom: 8,
  },
  programRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingVertical: 6,
  },
  programName: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: "500",
    color: EDU.onSurface,
  },
  searchNote: {
    fontSize: 11,
    lineHeight: 15,
    fontStyle: "italic",
    color: EDU.onSurfaceVariant,
    marginBottom: 10,
  },
  programNote: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    backgroundColor: "rgba(243,244,245,0.35)",
    padding: 12,
  },
  programNoteText: {
    fontSize: 12.5,
    lineHeight: 18,
    fontStyle: "italic",
    color: EDU.onSurfaceVariant,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  footerButton: {
    minHeight: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  footerCloseButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    backgroundColor: EDU.surfaceContainerLowest,
  },
  footerCloseText: {
    fontSize: 12.5,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurface,
  },
  footerSaveButton: {
    flex: 1.35,
    backgroundColor: EDU.primary,
    shadowColor: EDU.primary,
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  footerSaveText: {
    fontSize: 12.5,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: "#ffffff",
  },
});
