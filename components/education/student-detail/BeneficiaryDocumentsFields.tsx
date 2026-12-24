import { MaterialIcons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { WebSelectField } from "@/components/ui/FormFields";
import {
  BENEFICIARY_DOCUMENT_SECTIONS,
  BENEFICIARY_DOCUMENTS,
  DOCUMENT_SUPPORT_TYPES,
  INSURANCE_CATEGORIES,
  createEmptyCustomDocument,
  createEmptyDocumentEntry,
  getDocumentPolicies,
  getSupportLabel,
} from "@/lib/beneficiaryDocuments";
import { EDU } from "../educationTheme";

type PendingConfirm = {
  title: string;
  message: string;
  onConfirm: () => void;
};

function YesNoToggle({
  value,
  onChange,
}: {
  value: "yes" | "no";
  onChange: (value: "yes" | "no") => void;
}) {
  return (
    <View style={styles.yesNoRow}>
      {(["yes", "no"] as const).map((option) => {
        const active = value === option;
        return (
          <TouchableOpacity
            key={option}
            onPress={() => onChange(option)}
            style={[styles.yesNoButton, active && styles.yesNoButtonActive]}
          >
            <Text style={[styles.yesNoText, active && styles.yesNoTextActive]}>
              {option === "yes" ? "Yes" : "No"}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/**
 * Mobile port of aman_foundation/src/components/documents/BeneficiaryDocumentsFields.jsx.
 * Uses the same registry, support labels, policy entries and validation errors.
 */
export function BeneficiaryDocumentsFields({
  documents,
  onUpdate,
  errors = {},
  excludeTypes = ["BANK_ACCOUNT"],
}: {
  documents: Record<string, any>;
  onUpdate: (type: string, patch: Record<string, any>) => void;
  errors?: Record<string, string>;
  excludeTypes?: string[];
}) {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() =>
    BENEFICIARY_DOCUMENT_SECTIONS.reduce(
      (state: Record<string, boolean>, section: any) => {
        state[section.key] = Boolean(section.defaultOpen);
        return state;
      },
      {},
    ),
  );
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  const sections = useMemo(
    () =>
      BENEFICIARY_DOCUMENT_SECTIONS.map((section: any) => ({
        ...section,
        documents: BENEFICIARY_DOCUMENTS.filter(
          (document: any) =>
            document.section === section.key &&
            !excludeTypes.includes(document.type),
        ),
      })).filter((section: any) => section.documents.length > 0),
    [excludeTypes],
  );

  const updateDocument = (type: string, patch: Record<string, any>) => {
    onUpdate(type, patch);
  };

  const handleHasDocument = (
    document: any,
    entry: any,
    value: "yes" | "no",
  ) => {
    if (value === "yes") {
      const policies = getDocumentPolicies(entry);
      updateDocument(document.type, {
        hasDocument: true,
        answered: true,
        supportType: null,
        ...(document.supportsPolicies && policies.length === 0
          ? { policies: [{ category: "HEALTH", policyNumber: "" }] }
          : {}),
      });
      return;
    }
    updateDocument(document.type, {
      hasDocument: false,
      answered: true,
      identifier: "",
      identifier2: "",
      supportType: null,
      policies: [],
    });
  };

  const handleSupport = (document: any, entry: any, checked: boolean) => {
    updateDocument(document.type, {
      supportType: checked
        ? entry.hasDocument
          ? DOCUMENT_SUPPORT_TYPES.CORRECTION
          : DOCUMENT_SUPPORT_TYPES.CREATION
        : null,
      answered: true,
    });
  };

  const updatePolicy = (
    document: any,
    entry: any,
    index: number,
    patch: Record<string, any>,
  ) => {
    const policies = getDocumentPolicies(entry).map((policy: any, i: number) =>
      i === index ? { ...policy, ...patch } : policy,
    );
    updateDocument(document.type, { policies, answered: true });
  };

  const addPolicy = (document: any, entry: any) => {
    updateDocument(document.type, {
      policies: [
        ...getDocumentPolicies(entry),
        { category: "HEALTH", policyNumber: "" },
      ],
      answered: true,
    });
  };

  const removePolicy = (document: any, entry: any, index: number) => {
    setPendingConfirm({
      title: "Remove Policy",
      message: "Remove this insurance policy entry?",
      onConfirm: () =>
        updateDocument(document.type, {
          policies: getDocumentPolicies(entry).filter(
            (_: any, policyIndex: number) => policyIndex !== index,
          ),
          answered: true,
        }),
    });
  };

  const updateCustomItem = (
    document: any,
    entry: any,
    index: number,
    patch: Record<string, any>,
  ) => {
    const items = (entry.items || []).map((item: any, i: number) =>
      i === index ? { ...item, ...patch } : item,
    );
    updateDocument(document.type, { items, answered: true });
  };

  const addCustomItem = (document: any, entry: any) => {
    updateDocument(document.type, {
      items: [...(entry.items || []), createEmptyCustomDocument()],
      answered: true,
    });
  };

  const removeCustomItem = (document: any, entry: any, index: number) => {
    setPendingConfirm({
      title: "Remove Document",
      message: "Remove this custom document entry?",
      onConfirm: () => {
        const items = (entry.items || []).filter(
          (_: any, itemIndex: number) => itemIndex !== index,
        );
        updateDocument(document.type, { items, answered: items.length > 0 });
      },
    });
  };

  const renderIdentifier = (document: any, entry: any, secondary = false) => {
    const value = secondary ? entry.identifier2 : entry.identifier;
    const label = secondary
      ? document.identifier2Label
      : document.identifierLabel;
    const placeholder = secondary
      ? document.identifier2Placeholder
      : document.identifierPlaceholder;
    const maxLength = secondary
      ? document.identifier2MaxLength
      : document.identifierMaxLength;
    const numeric = !secondary && document.identifierInputMode === "numeric";
    const sanitize = secondary
      ? document.sanitizeIdentifier2
      : document.sanitizeIdentifier;

    return (
      <View style={{ gap: 4 }}>
        <Text style={styles.microLabel}>{label}</Text>
        <TextInput
          value={value || ""}
          onChangeText={(next) =>
            updateDocument(document.type, {
              [secondary ? "identifier2" : "identifier"]: sanitize
                ? sanitize(next)
                : next,
              answered: true,
            })
          }
          placeholder={placeholder}
          placeholderTextColor="rgba(61,73,69,0.6)"
          maxLength={maxLength}
          keyboardType={numeric ? "number-pad" : "default"}
          autoCapitalize={numeric ? "none" : "characters"}
          style={styles.input}
        />
      </View>
    );
  };

  const renderSupportCheckbox = (document: any, entry: any) => {
    const checked = Boolean(entry.supportType);
    return (
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => handleSupport(document, entry, !checked)}
        style={styles.supportRow}
      >
        <MaterialIcons
          name={checked ? "check-box" : "check-box-outline-blank"}
          size={20}
          color={checked ? EDU.primary : EDU.outline}
        />
        <Text style={styles.supportText}>
          {getSupportLabel(document, Boolean(entry.hasDocument))}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderPolicies = (document: any, entry: any) => {
    const policies = getDocumentPolicies(entry);
    return (
      <View style={{ gap: 8 }}>
        {policies.map((policy: any, index: number) => (
          <View key={index} style={styles.policyBox}>
            <WebSelectField
              label="Insurance Type"
              value={policy.category || "HEALTH"}
              options={INSURANCE_CATEGORIES}
              onChange={(value) =>
                updatePolicy(document, entry, index, { category: value })
              }
              searchable={false}
              presentation="inline"
              compact
              containerStyle={{ marginBottom: 8 }}
            />
            <View style={{ gap: 4 }}>
              <Text style={styles.microLabel}>Policy Number</Text>
              <TextInput
                value={policy.policyNumber || ""}
                onChangeText={(next) =>
                  updatePolicy(document, entry, index, {
                    policyNumber: next.toUpperCase().replace(/[^A-Z0-9-]/g, ""),
                  })
                }
                placeholder="e.g. POL-123456"
                placeholderTextColor="rgba(61,73,69,0.6)"
                maxLength={30}
                style={styles.input}
              />
            </View>
            <TouchableOpacity
              onPress={() => removePolicy(document, entry, index)}
              style={styles.policyRemove}
            >
              <MaterialIcons name="delete-outline" size={16} color={EDU.error} />
              <Text style={styles.policyRemoveText}>Remove</Text>
            </TouchableOpacity>
          </View>
        ))}
        {policies.length === 0 ? (
          <Text style={styles.italicHint}>
            Add a policy number to record this insurance.
          </Text>
        ) : null}
        <TouchableOpacity
          onPress={() => addPolicy(document, entry)}
          style={styles.outlineAddButton}
        >
          <MaterialIcons name="add" size={16} color={EDU.primary} />
          <Text style={styles.outlineAddText}>Add Policy</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderCustomDocuments = (document: any, entry: any, error?: string) => {
    const items = entry.items || [];
    return (
      <View style={{ gap: 10 }}>
        {items.length === 0 ? (
          <Text style={styles.italicHint}>No other documents added yet.</Text>
        ) : null}
        {items.map((item: any, index: number) => (
          <View key={item.id} style={styles.customCard}>
            <View style={{ gap: 4 }}>
              <Text style={styles.microLabel}>Document Name</Text>
              <TextInput
                value={item.label || ""}
                onChangeText={(value) =>
                  updateCustomItem(document, entry, index, {
                    label: value,
                    answered: true,
                  })
                }
                placeholder="e.g. Land Record Certificate"
                placeholderTextColor="rgba(61,73,69,0.6)"
                maxLength={60}
                style={styles.input}
              />
            </View>
            <View style={{ gap: 4 }}>
              <Text style={styles.microLabel}>
                Does the participant have this document?
              </Text>
              <View style={{ alignSelf: "flex-start" }}>
                <YesNoToggle
                  value={item.hasDocument ? "yes" : "no"}
                  onChange={(value) =>
                    updateCustomItem(document, entry, index, {
                      hasDocument: value === "yes",
                      answered: true,
                      identifier: value === "no" ? "" : item.identifier,
                      supportType: null,
                    })
                  }
                />
              </View>
            </View>
            {item.hasDocument ? (
              <View style={{ gap: 4 }}>
                <Text style={styles.microLabel}>
                  Document Number (optional)
                </Text>
                <TextInput
                  value={item.identifier || ""}
                  onChangeText={(value) =>
                    updateCustomItem(document, entry, index, {
                      identifier: value,
                      answered: true,
                    })
                  }
                  placeholder="e.g. certificate or reference number"
                  placeholderTextColor="rgba(61,73,69,0.6)"
                  maxLength={60}
                  style={styles.input}
                />
              </View>
            ) : null}
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() =>
                updateCustomItem(document, entry, index, {
                  supportType: item.supportType
                    ? null
                    : item.hasDocument
                      ? DOCUMENT_SUPPORT_TYPES.CORRECTION
                      : DOCUMENT_SUPPORT_TYPES.CREATION,
                  answered: true,
                })
              }
              style={styles.supportRow}
            >
              <MaterialIcons
                name={item.supportType ? "check-box" : "check-box-outline-blank"}
                size={20}
                color={item.supportType ? EDU.primary : EDU.outline}
              />
              <Text style={styles.supportText}>
                {item.hasDocument
                  ? "Needs help/support correcting this document"
                  : "Needs help/support obtaining this document"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => removeCustomItem(document, entry, index)}
              style={styles.customRemove}
            >
              <MaterialIcons name="delete-outline" size={16} color={EDU.error} />
              <Text style={styles.policyRemoveText}>Remove</Text>
            </TouchableOpacity>
          </View>
        ))}
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <TouchableOpacity
          onPress={() => addCustomItem(document, entry)}
          style={styles.outlineAddButton}
        >
          <MaterialIcons name="add" size={16} color={EDU.primary} />
          <Text style={styles.outlineAddText}>Add Document</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={{ gap: 10 }}>
      {sections.map((section: any) => {
        const isOpen = Boolean(openSections[section.key]);
        const answeredCount = section.documents.filter((document: any) => {
          const entry = documents?.[document.type];
          if (document.isCustomList) return Boolean(entry?.items?.length);
          return Boolean(entry?.answered);
        }).length;
        const hasError = section.documents.some(
          (document: any) => errors[document.type],
        );

        return (
          <View key={section.key} style={styles.sectionBox}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() =>
                setOpenSections((prev) => ({
                  ...prev,
                  [section.key]: !prev[section.key],
                }))
              }
              style={styles.sectionHeader}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.sectionTitleRow}>
                  <Text style={styles.sectionLabel}>{section.label}</Text>
                  <View style={styles.countBadge}>
                    <Text style={styles.countBadgeText}>
                      {answeredCount}/{section.documents.length} answered
                    </Text>
                  </View>
                  {hasError ? (
                    <View style={styles.errorBadge}>
                      <Text style={styles.errorBadgeText}>Needs attention</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.sectionDescription}>{section.description}</Text>
              </View>
              <MaterialIcons
                name={isOpen ? "expand-less" : "expand-more"}
                size={22}
                color={EDU.onSurfaceVariant}
              />
            </TouchableOpacity>

            {isOpen ? (
              <View style={styles.sectionBody}>
                {section.documents.map((document: any) => {
                  const rawEntry = documents?.[document.type];
                  const entry =
                    rawEntry ||
                    (document.isCustomList
                      ? { items: [] }
                      : createEmptyDocumentEntry());
                  const error = errors[document.type];

                  if (document.isCustomList) {
                    return (
                      <View key={document.type} style={styles.docCard}>
                        <Text style={styles.docTitle}>{document.label}</Text>
                        {document.description ? (
                          <Text style={styles.docDescription}>{document.description}</Text>
                        ) : null}
                        {renderCustomDocuments(document, entry, error)}
                      </View>
                    );
                  }

                  return (
                    <View key={document.type} style={styles.docCard}>
                      <View style={styles.docHeader}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.docTitle}>{document.label}</Text>
                          {document.description ? (
                            <Text style={styles.docDescription}>{document.description}</Text>
                          ) : null}
                        </View>
                        <YesNoToggle
                          value={entry.hasDocument ? "yes" : "no"}
                          onChange={(value) =>
                            handleHasDocument(document, entry, value)
                          }
                        />
                      </View>

                      {entry.hasDocument ? (
                        <>
                          {document.supportsPolicies
                            ? renderPolicies(document, entry)
                            : document.hasIdentifier !== false && (
                                <View style={{ gap: 8 }}>
                                  {renderIdentifier(document, entry)}
                                  {document.hasSecondaryIdentifier
                                    ? renderIdentifier(document, entry, true)
                                    : null}
                                </View>
                              )}
                          {renderSupportCheckbox(document, entry)}
                        </>
                      ) : (
                        <>
                          <Text style={styles.italicHint}>
                            No {document.label} available.
                          </Text>
                          {renderSupportCheckbox(document, entry)}
                        </>
                      )}

                      {error ? <Text style={styles.errorText}>{error}</Text> : null}
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>
        );
      })}

      <ConfirmDialog
        visible={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ""}
        message={pendingConfirm?.message || ""}
        confirmText="Remove"
        onClose={() => setPendingConfirm(null)}
        onConfirm={() => {
          const pending = pendingConfirm;
          setPendingConfirm(null);
          pending?.onConfirm();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  sectionBox: {
    borderWidth: 1,
    borderColor: EDU.surfaceContainerHigh,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: EDU.surfaceContainerLowest,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "rgba(243,244,245,0.5)",
  },
  sectionTitleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  sectionLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: EDU.primary,
  },
  countBadge: {
    borderRadius: 999,
    backgroundColor: EDU.surfaceContainerHigh,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  countBadgeText: { fontSize: 9, fontWeight: "700", color: EDU.onSurfaceVariant },
  errorBadge: {
    borderRadius: 999,
    backgroundColor: EDU.errorContainer,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  errorBadgeText: { fontSize: 9, fontWeight: "700", color: EDU.onErrorContainer },
  sectionDescription: {
    marginTop: 2,
    fontSize: 10.5,
    lineHeight: 15,
    color: EDU.onSurfaceVariant,
  },
  sectionBody: {
    padding: 10,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: EDU.surfaceContainerHigh,
  },
  docCard: {
    borderWidth: 1,
    borderColor: EDU.surfaceContainerHigh,
    borderRadius: 10,
    padding: 11,
    gap: 8,
  },
  docHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  docTitle: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  docDescription: {
    marginTop: 2,
    fontSize: 10.5,
    lineHeight: 15,
    color: EDU.onSurfaceVariant,
  },
  yesNoRow: { flexDirection: "row", gap: 4 },
  yesNoButton: {
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: EDU.surface,
  },
  yesNoButtonActive: { backgroundColor: EDU.primary, borderColor: EDU.primary },
  yesNoText: { fontSize: 11, fontWeight: "600", color: EDU.onSurfaceVariant },
  yesNoTextActive: { color: "#ffffff" },
  microLabel: {
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 0.3,
    textTransform: "uppercase",
    color: EDU.onSurfaceVariant,
  },
  input: {
    minHeight: 38,
    borderWidth: 1,
    borderColor: EDU.outlineVariant,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    color: EDU.onSurface,
    backgroundColor: EDU.surface,
  },
  supportRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
    borderRadius: 8,
    backgroundColor: "rgba(243,244,245,0.6)",
    paddingHorizontal: 9,
    paddingVertical: 8,
  },
  supportText: { flex: 1, fontSize: 11.5, lineHeight: 16, color: EDU.onSurface },
  italicHint: {
    fontSize: 10.5,
    lineHeight: 15,
    fontStyle: "italic",
    color: EDU.onSurfaceVariant,
  },
  errorText: { fontSize: 11, fontWeight: "600", color: EDU.error },
  policyBox: {
    borderWidth: 1,
    borderColor: EDU.surfaceContainerHigh,
    borderRadius: 8,
    padding: 9,
    backgroundColor: EDU.surfaceContainerLow,
  },
  policyRemove: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-end",
  },
  policyRemoveText: { fontSize: 11, fontWeight: "600", color: EDU.error },
  outlineAddButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: "rgba(0,104,87,0.3)",
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  outlineAddText: { fontSize: 11, fontWeight: "600", color: EDU.primary },
  customCard: {
    borderWidth: 1,
    borderColor: EDU.surfaceContainerHigh,
    borderRadius: 8,
    padding: 10,
    gap: 8,
    backgroundColor: "rgba(243,244,245,0.3)",
  },
  customRemove: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: "rgba(186,26,26,0.3)",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
});
