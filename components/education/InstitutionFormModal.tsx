import { MaterialIcons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { WebModal } from "@/components/ui/WebModal";
import {
  WebSelectField,
  WebTextField,
} from "@/components/ui/FormFields";
import { getDistrictsForState, INDIA_STATES } from "@/lib/indiaLocations";
import { isValidMapEmbedUrl, extractMapEmbedUrl } from "@/lib/mapUrl";
import {
  EMPTY_INSTITUTION_FORM,
  INSTITUTION_CONFIG,
  institutionFormFromRecord,
  institutionInputTransforms,
  validateInstitutionForm,
  type InstitutionFormState,
  type InstitutionKind,
  type InstitutionRecord,
} from "@/lib/education/institutions";
import { EDU } from "./educationTheme";

/**
 * Web-parity Add/Edit form for Partner Schools and After School Centres.
 * Mirrors the fields, labels, helpers and validation in
 * aman_foundation/src/app/education/{schools,after-school-centres}/page.js
 * and the edit modal in the corresponding [id]/page.js.
 */
export function InstitutionFormModal({
  visible,
  kind,
  mode = "create",
  initial,
  saving,
  serverError,
  enrolledCount,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  kind: InstitutionKind;
  mode?: "create" | "edit";
  initial?: InstitutionRecord | Partial<InstitutionFormState> | null;
  saving: boolean;
  serverError?: string | null;
  enrolledCount?: number;
  onClose: () => void;
  onSubmit: (form: InstitutionFormState) => void | Promise<void>;
}) {
  const config = INSTITUTION_CONFIG[kind];
  const isSchool = kind === "school";
  const [form, setForm] = useState<InstitutionFormState>(EMPTY_INSTITUTION_FORM);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setLocalError(null);
    if (!initial) {
      setForm(EMPTY_INSTITUTION_FORM);
      return;
    }
    if ("leadName" in initial) {
      setForm({ ...EMPTY_INSTITUTION_FORM, ...(initial as Partial<InstitutionFormState>) });
    } else {
      setForm(institutionFormFromRecord(initial as InstitutionRecord, kind));
    }
  }, [visible, initial, kind]);

  const update = <K extends keyof InstitutionFormState>(
    key: K,
    value: InstitutionFormState[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (localError) setLocalError(null);
  };

  const stateOptions = useMemo(() => {
    const names = INDIA_STATES.map((state: { name: string }) => state.name);
    if (form.state && !names.includes(form.state)) names.push(form.state);
    return names.map((name) => ({ label: name, value: name }));
  }, [form.state]);

  const districtOptions = useMemo(() => {
    const names = getDistrictsForState(form.state);
    if (form.district && !names.includes(form.district)) names.push(form.district);
    return names.map((name) => ({ label: name, value: name }));
  }, [form.state, form.district]);

  const mapInvalid = Boolean(form.mapUrl) && !isValidMapEmbedUrl(form.mapUrl);
  const title =
    mode === "edit"
      ? isSchool
        ? "Edit School Profile"
        : "Edit Centre Profile"
      : config.addTitle;
  const subtitle =
    mode === "edit"
      ? isSchool
        ? "Principal name, UDISE code and location are required."
        : undefined
      : config.addSubtitle;
  const submitLabel =
    mode === "edit" ? "Save Changes" : isSchool ? "Add School" : "Add Centre";
  const closeLabel = mode === "edit" && !isSchool ? "Cancel" : "Close";
  const strengthHint = (noun: string) =>
    mode === "edit" && enrolledCount !== undefined
      ? `Full ${noun} strength. Aman Foundation currently works with ${enrolledCount} students here.`
      : `Full ${noun} strength, including students outside Aman Foundation.`;

  const submit = () => {
    const error = validateInstitutionForm(kind, form);
    if (error) {
      setLocalError(error);
      return;
    }
    setLocalError(null);
    void onSubmit(form);
  };

  return (
    <WebModal
      visible={visible}
      title={title}
      subtitle={subtitle}
      icon={mode === "edit" ? "edit" : "add"}
      onClose={onClose}
      footer={
        <View style={styles.footer}>
          <TouchableOpacity
            activeOpacity={0.8}
            disabled={saving}
            onPress={submit}
            style={[styles.primaryButton, saving && { opacity: 0.55 }]}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : null}
            <Text style={styles.primaryButtonText}>
              {saving
                ? mode === "edit"
                  ? "Saving..."
                  : "Adding..."
                : submitLabel}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.75}
            disabled={saving}
            onPress={onClose}
            style={[styles.secondaryButton, saving && { opacity: 0.55 }]}
          >
            <Text style={styles.secondaryButtonText}>{closeLabel}</Text>
          </TouchableOpacity>
        </View>
      }
    >
      {localError || serverError ? (
        <View style={styles.errorBox}>
          <MaterialIcons name="error-outline" size={18} color={EDU.error} />
          <Text style={styles.errorText}>{localError || serverError}</Text>
        </View>
      ) : null}

      {isSchool ? (
        <>
          <WebTextField
            label="School Name"
            required
            value={form.name}
            onChangeText={(value) => update("name", value)}
            placeholder="School name"
          />
          <WebTextField
            label="Principal / Headmaster Name"
            required
            value={form.leadName}
            onChangeText={(value) =>
              update("leadName", institutionInputTransforms.leadingName(value))
            }
            maxLength={60}
          />
          <WebTextField
            label="UDISE Code"
            required
            value={form.udiseCode}
            onChangeText={(value) =>
              update(
                "udiseCode",
                institutionInputTransforms.digits(value).slice(0, 11),
              )
            }
            keyboardType="number-pad"
            maxLength={11}
            hint="11-digit UDISE code."
          />
          <WebTextField
            label="Email"
            value={form.email}
            onChangeText={(value) => update("email", value)}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
          />
          <WebTextField
            label="Phone"
            required
            value={form.phone}
            onChangeText={(value) =>
              update("phone", institutionInputTransforms.phone(value))
            }
            keyboardType="phone-pad"
            maxLength={10}
            hint="10 digits, numbers only (no +91)."
          />

          <Text style={styles.sectionLabel}>Address</Text>
          <WebTextField
            label="Address Line"
            required
            value={form.addressLine}
            onChangeText={(value) => update("addressLine", value)}
            placeholder="House / street / village"
            maxLength={160}
          />
          <WebTextField
            label="City / Location"
            required
            value={form.location}
            onChangeText={(value) => update("location", value)}
          />
          <WebSelectField
            label="State"
            required
            value={form.state}
            options={stateOptions}
            onChange={(value) => {
              setForm((prev) => ({ ...prev, state: value, district: "" }));
              if (localError) setLocalError(null);
            }}
            placeholder="Select state"
            searchPlaceholder="Search states..."
            emptyText="No states found"
            presentation="inline"
          />
          <WebSelectField
            label="District"
            required
            value={form.district}
            options={districtOptions}
            onChange={(value) => update("district", value)}
            placeholder={form.state ? "Select district" : "Select state first"}
            searchPlaceholder="Search districts..."
            emptyText="No districts found"
            disabled={!form.state}
            presentation="inline"
          />
          <WebTextField
            label="Pincode"
            required
            value={form.pincode}
            onChangeText={(value) =>
              update(
                "pincode",
                institutionInputTransforms.digits(value).slice(0, 6),
              )
            }
            keyboardType="number-pad"
            maxLength={6}
            hint="6 digits."
          />
        </>
      ) : (
        <>
          <WebTextField
            label="Centre Name"
            required
            value={form.name}
            onChangeText={(value) => update("name", value)}
            placeholder="Centre name"
          />
          <WebTextField
            label="Coordinator Name"
            required
            value={form.leadName}
            onChangeText={(value) =>
              update("leadName", institutionInputTransforms.leadingName(value))
            }
            maxLength={60}
          />
          <WebTextField
            label="Email"
            value={form.email}
            onChangeText={(value) => update("email", value)}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
          />
          <WebTextField
            label="Phone"
            required
            value={form.phone}
            onChangeText={(value) =>
              update("phone", institutionInputTransforms.phone(value))
            }
            keyboardType="phone-pad"
            maxLength={10}
            hint="10 digits, numbers only (no +91)."
          />
          <WebTextField
            label="Location / City"
            required
            value={form.location}
            onChangeText={(value) => update("location", value)}
          />
          <WebTextField
            label="Total Students (Centre)"
            required
            value={form.totalStudents}
            onChangeText={(value) =>
              update(
                "totalStudents",
                institutionInputTransforms.digits(value).slice(0, 6),
              )
            }
            keyboardType="number-pad"
            maxLength={6}
            hint={strengthHint("centre")}
          />
          <WebTextField
            label="Total Teachers"
            required
            value={form.totalTeachers}
            onChangeText={(value) =>
              update(
                "totalTeachers",
                institutionInputTransforms.digits(value).slice(0, 5),
              )
            }
            keyboardType="number-pad"
            maxLength={5}
          />
        </>
      )}

      {!isSchool ? (
        <WebTextField
          label="Address"
          required
          value={form.addressLine}
          onChangeText={(value) => update("addressLine", value)}
          multiline
          numberOfLines={2}
        />
      ) : null}

      <View style={styles.mapField}>
        <Text style={styles.mapLabel}>
          GOOGLE MAPS EMBED URL OR IFRAME CODE
          <Text style={styles.requiredStar}> *</Text>
        </Text>
        <WebTextField
          value={form.mapUrl}
          onChangeText={(value) => update("mapUrl", extractMapEmbedUrl(value))}
          placeholder='Paste the embed URL, or the full <iframe src="..."> code'
          autoCapitalize="none"
          autoCorrect={false}
          multiline
          error={
            mapInvalid
              ? `Only valid Google Maps embed URLs will be shown on the ${
                  isSchool ? "school" : "centre"
                } page.`
              : null
          }
          containerStyle={{ marginBottom: 0 }}
        />
        <Text style={styles.mapHint}>
          In Google Maps, click Share → Embed a map, copy the iframe, and paste
          it here. The URL is extracted automatically.
        </Text>
      </View>

      {isSchool ? (
        <>
          <WebTextField
            label="Total Students (School)"
            required
            value={form.totalStudents}
            onChangeText={(value) =>
              update(
                "totalStudents",
                institutionInputTransforms.digits(value).slice(0, 6),
              )
            }
            keyboardType="number-pad"
            maxLength={6}
            hint={strengthHint("school")}
          />
          <WebTextField
            label="Total Teachers"
            required
            value={form.totalTeachers}
            onChangeText={(value) =>
              update(
                "totalTeachers",
                institutionInputTransforms.digits(value).slice(0, 5),
              )
            }
            keyboardType="number-pad"
            maxLength={5}
          />
        </>
      ) : null}
    </WebModal>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 8 },
  primaryButton: {
    minHeight: 40,
    borderRadius: 999,
    backgroundColor: EDU.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: 16,
  },
  primaryButtonText: { fontSize: 14, fontWeight: "700", color: "#ffffff" },
  secondaryButton: {
    minHeight: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    backgroundColor: EDU.surfaceContainerLowest,
  },
  secondaryButtonText: { fontSize: 14, fontWeight: "600", color: EDU.onSurface },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: EDU.errorContainer,
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  errorText: { flex: 1, fontSize: 12, lineHeight: 17, color: EDU.onErrorContainer },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 10,
  },
  mapField: { marginBottom: 16 },
  mapLabel: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
    marginBottom: 6,
  },
  requiredStar: { color: EDU.error },
  mapHint: {
    fontSize: 11,
    lineHeight: 16,
    color: EDU.onSurfaceVariant,
    marginTop: 6,
  },
});
