import { EDU, EDU_SHADOW } from "@/components/education/educationTheme";
import {
  WebDateField,
  WebSelectField,
  WebTextField,
} from "@/components/ui/FormFields";
import {
  CHALLENGES,
  COMMUNITY_TYPES,
  DATA_SOURCES,
  HEALTH_FACILITIES,
  HEALTH_ISSUES,
  HOUSEHOLD_OPTIONS,
  MIGRANT_TYPES,
  OCCUPATIONS,
  POPULATION_OPTIONS,
  QUARTER_OPTIONS,
  ROAD_OPTIONS,
  SCHOOL_OPTIONS,
  TRANSPORT_OPTIONS,
  WATER_SOURCES,
  WORK_NEEDED,
  YES_NO,
  assessmentToFormValues,
  createEmptyVillageAssessment,
  firstAssessmentError,
  getStepErrors,
  normalizeVillageName,
} from "@/lib/villageAssessments/schema";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type ToastTone = "success" | "error" | "info";

const STEP_TITLES: Record<number, string> = {
  1: "Demographics & Leadership",
  2: "Community Details",
  3: "Infrastructure & Basic Details",
  4: "Development Needs, Contacts & Surveyor",
};

function RadioGroup({
  label,
  options,
  value,
  onChange,
  error,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.groupLabel}>
        {label.toUpperCase()}
        <Text style={styles.requiredStar}> *</Text>
      </Text>
      <View style={[styles.optionBox, error && styles.optionBoxError]}>
        {options.map((option) => {
          const active = value === option;
          return (
            <TouchableOpacity
              key={option}
              activeOpacity={0.75}
              style={styles.optionRow}
              onPress={() => onChange(option)}
            >
              <MaterialIcons
                name={
                  active ? "radio-button-checked" : "radio-button-unchecked"
                }
                size={20}
                color={active ? EDU.primary : EDU.outline}
              />
              <Text style={styles.optionText}>{option}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

function CheckboxGrid({
  label,
  options,
  selected,
  onChange,
  error,
  max = null,
  onNotify,
}: {
  label: string;
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  error?: string;
  max?: number | null;
  onNotify?: (message: string, tone?: ToastTone) => void;
}) {
  const values = Array.isArray(selected) ? selected : [];

  const toggle = (option: string) => {
    if (values.includes(option)) {
      onChange(values.filter((item) => item !== option));
      return;
    }
    if (max && values.length >= max) {
      onNotify?.(`You can select a maximum of ${max} options.`, "error");
      return;
    }
    onChange([...values, option]);
  };

  return (
    <View style={{ marginBottom: 14 }}>
      <View style={styles.checkboxHeader}>
        <Text style={[styles.groupLabel, { flex: 1, marginBottom: 0 }]}>
          {label.toUpperCase()}
          <Text style={styles.requiredStar}> *</Text>
        </Text>
        {max ? (
          <View
            style={[
              styles.maxBadge,
              values.length === max && styles.maxBadgeReached,
            ]}
          >
            <Text
              style={[
                styles.maxBadgeText,
                values.length === max && styles.maxBadgeTextReached,
              ]}
            >
              {values.length} / {max}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={[styles.optionBox, error && styles.optionBoxError]}>
        {options.map((option) => {
          const checked = values.includes(option);
          return (
            <TouchableOpacity
              key={option}
              activeOpacity={0.75}
              style={styles.optionRow}
              onPress={() => toggle(option)}
            >
              <MaterialIcons
                name={checked ? "check-box" : "check-box-outline-blank"}
                size={20}
                color={checked ? EDU.primary : EDU.outline}
              />
              <Text style={styles.optionText}>{option}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

/**
 * Mobile port of aman_foundation/src/components/village-assessments/
 * VillageAssessmentForm.jsx. Four validated steps followed by a preview/summary
 * step controlled by the manager.
 */
export function VillageAssessmentForm({
  header,
  initialValues,
  mode = "create",
  onCancel,
  onPreview,
  onNotify,
}: {
  header?: React.ReactNode;
  initialValues?: Record<string, any> | null;
  mode?: "create" | "edit";
  onCancel: () => void;
  onPreview: (values: Record<string, any>) => void;
  onNotify?: (message: string, tone?: ToastTone) => void;
}) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const [values, setValues] = useState<Record<string, any>>(() =>
    initialValues
      ? assessmentToFormValues(initialValues)
      : createEmptyVillageAssessment(),
  );
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const scrollToTop = () => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const setField = (key: string, value: any) => {
    setValues((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };

  const showErrors = (nextErrors: Record<string, string>) => {
    setErrors(nextErrors);
    onNotify?.(firstAssessmentError(nextErrors), "error");
  };

  const validateCurrentStep = () => {
    const stepErrors = getStepErrors(values, step);
    if (Object.keys(stepErrors).length > 0) {
      showErrors(stepErrors);
      return false;
    }
    setErrors({});
    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    if (step < 4) {
      setStep((current) => current + 1);
      scrollToTop();
    } else {
      onPreview({
        ...values,
        villageName: normalizeVillageName(values.villageName),
      });
    }
  };

  const handlePrev = () => {
    if (step > 1) {
      setErrors({});
      setStep((current) => current - 1);
      scrollToTop();
    } else {
      onCancel();
    }
  };

  const goToStep = (target: number) => {
    if (target < step) {
      setErrors({});
      setStep(target);
      scrollToTop();
    }
  };

  const communityTypes = values.communityTypes || [];
  const showMigrantType = communityTypes.includes("Migrant Community");

  const appendDisasterChip = (chip: string) => {
    const current = String(values.disasterDetails || "").trim();
    if (!current) {
      setField("disasterDetails", chip);
    } else if (!current.toLowerCase().includes(chip.toLowerCase())) {
      setField("disasterDetails", `${current}, ${chip}`);
    }
  };

  return (
    <View style={styles.root}>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {header}

        <View style={styles.stepCard}>
          <View style={styles.stepTop}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.stepEyebrow}>
                {mode === "edit"
                  ? "Edit Village Assessment"
                  : "New Village Assessment"}
              </Text>
              <Text style={styles.stepVillageName} numberOfLines={1}>
                {String(values.villageName || "").trim() || "Village name"}
              </Text>
              <Text style={styles.stepLocation} numberOfLines={1}>
                {String(values.locationDetails || "").trim() ||
                  "District, Block, Panchayat"}
              </Text>
            </View>
            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>Step {step} of 4</Text>
            </View>
          </View>

          <View style={styles.progressRow}>
            {[1, 2, 3, 4].map((item) => (
              <TouchableOpacity
                key={item}
                activeOpacity={0.75}
                disabled={item > step}
                onPress={() => goToStep(item)}
                style={[
                  styles.progressBar,
                  item <= step
                    ? styles.progressBarActive
                    : styles.progressBarInactive,
                ]}
                accessibilityLabel={`Step ${item}: ${STEP_TITLES[item]}`}
              />
            ))}
          </View>
          <Text style={styles.stepTitle}>{STEP_TITLES[step]}</Text>
        </View>

        <View style={styles.formCard}>
          {step === 1 ? (
            <View>
              <View style={styles.highlightBox}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>
                    Village &amp; Leadership Details
                  </Text>
                  <Text style={styles.requiredNote}>* Required</Text>
                </View>

                <WebTextField
                  compact
                  label="Village Name"
                  required
                  value={values.villageName}
                  onChangeText={(value) => setField("villageName", value)}
                  placeholder="e.g. Kalgachia"
                  maxLength={100}
                  error={errors.villageName}
                />
                <WebTextField
                  compact
                  label="District, Block, Panchayat"
                  required
                  value={values.locationDetails}
                  onChangeText={(value) => setField("locationDetails", value)}
                  placeholder="e.g. Barpeta, Rupshi, Kalgachia"
                  maxLength={200}
                  error={errors.locationDetails}
                />
                <WebTextField
                  compact
                  label="Village Head Name"
                  required
                  value={values.villageHeadName}
                  onChangeText={(value) => setField("villageHeadName", value)}
                  placeholder="Enter Sarpanch / Gaon Burah name"
                  maxLength={120}
                  error={errors.villageHeadName}
                />
                <WebTextField
                  compact
                  label="Village Head Phone Number"
                  required
                  value={values.villageHeadPhone}
                  onChangeText={(value) =>
                    setField(
                      "villageHeadPhone",
                      String(value).replace(/\D/g, "").slice(0, 10),
                    )
                  }
                  placeholder="10-digit mobile number"
                  keyboardType="number-pad"
                  maxLength={10}
                  error={errors.villageHeadPhone}
                />
              </View>

              <WebDateField
                compact
                label="Visit Date"
                required
                value={values.visitDate}
                onChange={(value) => setField("visitDate", value)}
                error={errors.visitDate}
              />

              <View style={styles.divider} />
              <Text style={styles.sectionTitle}>Demographic information</Text>
              <RadioGroup
                label="Population (approximate)"
                options={POPULATION_OPTIONS}
                value={values.population}
                onChange={(value) => setField("population", value)}
                error={errors.population}
              />
              <RadioGroup
                label="Households"
                options={HOUSEHOLD_OPTIONS}
                value={values.households}
                onChange={(value) => setField("households", value)}
                error={errors.households}
              />
            </View>
          ) : null}

          {step === 2 ? (
            <View>
              <Text style={styles.sectionTitle}>Community Details</Text>
              <CheckboxGrid
                label="Community Types"
                options={COMMUNITY_TYPES}
                selected={values.communityTypes}
                onChange={(next) => setField("communityTypes", next)}
                error={errors.communityTypes}
                onNotify={onNotify}
              />

              {showMigrantType ? (
                <View style={styles.highlightBox}>
                  <RadioGroup
                    label="Migrant Community Nature"
                    options={MIGRANT_TYPES}
                    value={values.migrantType}
                    onChange={(value) => setField("migrantType", value)}
                    error={errors.migrantType}
                  />
                </View>
              ) : null}

              <WebTextField
                compact
                multiline
                label="Brief Description of the Community Culture and Other Important Aspects Observed By You"
                required
                value={values.communityCulture}
                onChangeText={(value) => setField("communityCulture", value)}
                placeholder="Enter community culture, festivals, social cohesion, etc."
                error={errors.communityCulture}
                style={{ minHeight: 96, textAlignVertical: "top" }}
              />

              <CheckboxGrid
                label="Select the top three occupations in this village"
                options={OCCUPATIONS}
                selected={values.topOccupations}
                onChange={(next) => setField("topOccupations", next)}
                max={3}
                error={errors.topOccupations}
                onNotify={onNotify}
              />

              <RadioGroup
                label="Any Migration Patterns?"
                options={YES_NO}
                value={values.migrationPatterns}
                onChange={(value) => setField("migrationPatterns", value)}
                error={errors.migrationPatterns}
              />
              <RadioGroup
                label="Disaster Vulnerability?"
                options={YES_NO}
                value={values.disasterVulnerability}
                onChange={(value) =>
                  setField("disasterVulnerability", value)
                }
                error={errors.disasterVulnerability}
              />

              {values.disasterVulnerability === "Yes" ? (
                <View style={styles.warningBox}>
                  <WebTextField
                    compact
                    label="Details of Disaster Vulnerability"
                    value={values.disasterDetails}
                    onChangeText={(value) => setField("disasterDetails", value)}
                    placeholder="e.g. Flood, Food scarcity, Erosion, Drought"
                    maxLength={400}
                  />
                  <View style={styles.chipRow}>
                    {["Flood", "Food", "Drought", "River Erosion"].map(
                      (chip) => (
                        <TouchableOpacity
                          key={chip}
                          activeOpacity={0.75}
                          style={styles.chipButton}
                          onPress={() => appendDisasterChip(chip)}
                        >
                          <Text style={styles.chipButtonText}>+ {chip}</Text>
                        </TouchableOpacity>
                      ),
                    )}
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}

          {step === 3 ? (
            <View>
              <Text style={styles.sectionTitle}>
                Infrastructure &amp; basic details
              </Text>
              <CheckboxGrid
                label="Available Drinking Water Sources"
                options={WATER_SOURCES}
                selected={values.waterSources}
                onChange={(next) => setField("waterSources", next)}
                error={errors.waterSources}
                onNotify={onNotify}
              />
              <RadioGroup
                label="Is drinking water available year-round?"
                options={YES_NO}
                value={values.waterYearRound}
                onChange={(value) => setField("waterYearRound", value)}
                error={errors.waterYearRound}
              />
              <RadioGroup
                label="Type of Road Connectivity"
                options={ROAD_OPTIONS}
                value={values.roadConnectivity}
                onChange={(value) => setField("roadConnectivity", value)}
                error={errors.roadConnectivity}
              />
              <RadioGroup
                label="Public Transport Availability"
                options={TRANSPORT_OPTIONS}
                value={values.publicTransport}
                onChange={(value) => setField("publicTransport", value)}
                error={errors.publicTransport}
              />
              <RadioGroup
                label="Nearest Primary School"
                options={SCHOOL_OPTIONS}
                value={values.nearestSchool}
                onChange={(value) => setField("nearestSchool", value)}
                error={errors.nearestSchool}
              />
              <RadioGroup
                label="Availability of ASHA/Health Worker"
                options={YES_NO}
                value={values.ashaAvailable}
                onChange={(value) => setField("ashaAvailable", value)}
                error={errors.ashaAvailable}
              />
              <CheckboxGrid
                label="Nearest Health Facility"
                options={HEALTH_FACILITIES}
                selected={values.healthFacility}
                onChange={(next) => setField("healthFacility", next)}
                error={errors.healthFacility}
                onNotify={onNotify}
              />
              <CheckboxGrid
                label="Common Health Issues"
                options={HEALTH_ISSUES}
                selected={values.healthIssues}
                onChange={(next) => setField("healthIssues", next)}
                error={errors.healthIssues}
                onNotify={onNotify}
              />
            </View>
          ) : null}

          {step === 4 ? (
            <View>
              <Text style={styles.sectionTitle}>
                Development Needs &amp; Contacts
              </Text>
              <RadioGroup
                label="Any NGO is working there?"
                options={YES_NO}
                value={values.ngoWorking}
                onChange={(value) => setField("ngoWorking", value)}
                error={errors.ngoWorking}
              />
              <RadioGroup
                label="Presence of SHGs (Self-Help Groups)"
                options={YES_NO}
                value={values.shgPresence}
                onChange={(value) => setField("shgPresence", value)}
                error={errors.shgPresence}
              />

              <CheckboxGrid
                label="Biggest Challenges Faced by the Village (Rank Top 3)"
                options={CHALLENGES}
                selected={values.biggestChallenges}
                onChange={(next) => setField("biggestChallenges", next)}
                max={3}
                error={errors.biggestChallenges}
                onNotify={onNotify}
              />

              <CheckboxGrid
                label="What Kind of Work is Needed?"
                options={WORK_NEEDED}
                selected={values.workNeeded}
                onChange={(next) => setField("workNeeded", next)}
                error={errors.workNeeded}
                onNotify={onNotify}
              />

              <RadioGroup
                label="Previous Work in This Village?"
                options={YES_NO}
                value={values.previousWork}
                onChange={(value) => setField("previousWork", value)}
                error={errors.previousWork}
              />
              <RadioGroup
                label="Preferred quarter for working"
                options={QUARTER_OPTIONS}
                value={values.preferredQuarter}
                onChange={(value) => setField("preferredQuarter", value)}
                error={errors.preferredQuarter}
              />

              <View style={styles.divider} />
              <WebTextField
                compact
                label="Emergency Contact Name"
                required
                value={values.emergencyName}
                onChangeText={(value) => setField("emergencyName", value)}
                placeholder="e.g. Saiful"
                maxLength={120}
                error={errors.emergencyName}
              />
              <WebTextField
                compact
                label="Emergency Contact Number"
                required
                value={values.emergencyPhone}
                onChangeText={(value) =>
                  setField(
                    "emergencyPhone",
                    String(value).replace(/\D/g, "").slice(0, 10),
                  )
                }
                placeholder="10-digit mobile number"
                keyboardType="number-pad"
                maxLength={10}
                error={errors.emergencyPhone}
              />

              <View style={styles.divider} />
              <Text style={styles.sectionTitle}>
                Data source &amp; surveyor details
              </Text>
              <WebSelectField
                compact
                label="Source of Data"
                required
                value={values.dataSource}
                options={DATA_SOURCES.map((source: string) => ({
                  value: source,
                  label: source,
                }))}
                onChange={(value) => setField("dataSource", value)}
                searchable={false}
                presentation="inline"
                error={errors.dataSource}
              />
              <WebTextField
                compact
                label="Name of Surveyor"
                required
                value={values.surveyorName}
                onChangeText={(value) => setField("surveyorName", value)}
                placeholder="e.g. Saif Uddin"
                maxLength={120}
                error={errors.surveyorName}
              />
              <WebDateField
                compact
                label="Date of Survey"
                required
                value={values.surveyDate}
                onChange={(value) => setField("surveyDate", value)}
                error={errors.surveyDate}
              />
              <WebTextField
                compact
                label="Partner Organisation Name"
                required
                value={values.partnerOrg}
                onChangeText={(value) => setField("partnerOrg", value)}
                maxLength={160}
                error={errors.partnerOrg}
              />
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View
        style={[
          styles.footerBar,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.75}
          style={styles.prevButton}
          onPress={handlePrev}
        >
          <Text style={styles.prevButtonText}>
            {step === 1 ? "Cancel" : "Previous"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.nextButton}
          onPress={handleNext}
        >
          <Text style={styles.nextButtonText}>
            {step === 4 ? "Review Summary" : "Next"}
          </Text>
          <MaterialIcons name="arrow-forward" size={16} color="#ffffff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: EDU.surface },
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 28,
  },
  stepCard: {
    borderRadius: 16,
    backgroundColor: EDU.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    padding: 16,
    marginBottom: 14,
    ...EDU_SHADOW,
  },
  stepTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  stepEyebrow: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: EDU.primary,
  },
  stepVillageName: {
    marginTop: 4,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: "700",
    color: EDU.onSurface,
  },
  stepLocation: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
    color: EDU.onSurfaceVariant,
  },
  stepPill: {
    borderRadius: 999,
    backgroundColor: "rgba(0,104,87,0.1)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexShrink: 0,
  },
  stepPillText: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: "700",
    color: EDU.primary,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
  },
  progressBar: {
    flex: 1,
    height: 8,
    borderRadius: 999,
  },
  progressBarActive: { backgroundColor: EDU.primary },
  progressBarInactive: { backgroundColor: EDU.surfaceContainerHigh },
  stepTitle: {
    marginTop: 8,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: EDU.onSurfaceVariant,
  },
  formCard: {
    borderRadius: 16,
    backgroundColor: EDU.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.16)",
    padding: 16,
    ...EDU_SHADOW,
  },
  highlightBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(0,104,87,0.15)",
    backgroundColor: "rgba(0,104,87,0.04)",
    padding: 12,
    marginBottom: 14,
  },
  warningBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(245,158,11,0.5)",
    backgroundColor: "#fffbeb",
    padding: 12,
    marginBottom: 14,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "700",
    color: EDU.onSurface,
    marginBottom: 10,
  },
  requiredNote: {
    fontSize: 9.5,
    lineHeight: 13,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  divider: {
    height: 1,
    backgroundColor: "rgba(188,202,196,0.25)",
    marginVertical: 14,
  },
  groupLabel: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: EDU.onSurfaceVariant,
    marginBottom: 6,
  },
  requiredStar: { color: EDU.error },
  optionBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.55)",
    backgroundColor: "rgba(237,238,239,0.3)",
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  optionBoxError: { borderColor: EDU.error },
  optionRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    paddingVertical: 7,
    paddingHorizontal: 2,
  },
  optionText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
    color: EDU.onSurface,
  },
  checkboxHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  maxBadge: {
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainer,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  maxBadgeReached: { backgroundColor: "rgba(0,104,87,0.1)" },
  maxBadgeText: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: "700",
    color: EDU.onSurfaceVariant,
  },
  maxBadgeTextReached: { color: EDU.primary },
  errorText: {
    marginTop: 5,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "500",
    color: EDU.error,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  chipButton: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    backgroundColor: EDU.surfaceContainerLowest,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipButtonText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: "600",
    color: EDU.onSurface,
  },
  footerBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(188,202,196,0.2)",
    backgroundColor: EDU.surfaceContainerLowest,
  },
  prevButton: {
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
  prevButtonText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurface,
  },
  nextButton: {
    minHeight: 40,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 9,
    shadowColor: EDU.primary,
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  nextButtonText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: "#ffffff",
  },
});
