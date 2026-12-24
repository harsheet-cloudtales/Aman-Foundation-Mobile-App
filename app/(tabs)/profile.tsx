import { FellowAssignmentsSection } from "@/components/fellows/FellowAssignmentsSection";
import { FellowBasicDetailsView } from "@/components/fellows/FellowBasicDetailsView";
import { FellowDebriefSection } from "@/components/fellows/FellowDebriefSection";
import { FellowLdjcSection } from "@/components/fellows/FellowLdjcSection";
import { FellowSurveysSection } from "@/components/fellows/FellowSurveysSection";
import { IndividualFeedbackSection } from "@/components/fellows/IndividualFeedbackSection";
import { MonthlyPlanner } from "@/components/fellows/MonthlyPlanner";
import { PersonalDetailsForm } from "@/components/fellows/PersonalDetailsForm";
import { TeamCheckInSection } from "@/components/profile/TeamCheckInSection";
import { WebSelectField } from "@/components/ui/FormFields";
import { PdfViewerModal } from "@/components/ui/PdfViewerModal";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { ErrorNotice, LoadingState, UI } from "@/components/ui/kit";
import { Avatar } from "@/components/ui/Avatar";
import { WebModal } from "@/components/ui/WebModal";
import { useToast } from "@/context/ToastContext";
import { api, getApiBaseUrl } from "@/lib/api";
import { FELLOW_TABS } from "@/lib/fellowTabs";
import { errorMessage, formatDate } from "@/lib/format";
import { resolveMediaUrl } from "@/lib/media";
import { getMissingProfileFields } from "@/lib/profileCompleteness";
import { getStaffProfileTabs } from "@/lib/profileTabs";
import { formatRoleLabel, isProgramStaffRole } from "@/lib/roles";
import { useAuth } from "@/lib/useAuth";
import { MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

function SummaryField({
  icon,
  label,
  value,
  sub,
}: {
  icon: string;
  label: string;
  value?: string | null;
  sub?: string | null;
}) {
  const display = value || "Not provided";
  return (
    <View style={styles.summaryField}>
      <View style={styles.summaryLabelRow}>
        <MaterialIcons name={icon as never} size={15} color="rgba(0,104,87,0.8)" />
        <Text style={styles.summaryLabel}>{label.toUpperCase()}</Text>
      </View>
      <Text style={[styles.summaryValue, !value && styles.summaryValueEmpty]}>
        {display}
      </Text>
      {sub ? <Text style={styles.summarySub}>{sub}</Text> : null}
    </View>
  );
}

function PasswordInput({
  label,
  required = false,
  value,
  onChangeText,
  show,
  onToggleShow,
  hint,
}: {
  label: string;
  required?: boolean;
  value: string;
  onChangeText: (value: string) => void;
  show: boolean;
  onToggleShow: () => void;
  hint?: string;
}) {
  return (
    <View>
      <Text style={styles.passwordLabel}>
        {label.toUpperCase()}
        {required ? <Text style={{ color: "#ba1a1a" }}> *</Text> : null}
      </Text>
      <View style={{ position: "relative" }}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.passwordInput}
        />
        <TouchableOpacity
          onPress={onToggleShow}
          style={styles.eyeButton}
          hitSlop={6}
          accessibilityLabel={show ? `Hide ${label}` : `Show ${label}`}
        >
          <MaterialIcons
            name={show ? "visibility-off" : "visibility"}
            size={19}
            color="#3d4945"
          />
        </TouchableOpacity>
      </View>
      {hint ? <Text style={styles.passwordHint}>{hint}</Text> : null}
    </View>
  );
}

export default function ProfileScreen() {
  const {
    tab: requestedTabParam,
    edit: requestedEditParam,
    complete: requestedCompleteParam,
  } = useLocalSearchParams<{ tab?: string; edit?: string; complete?: string }>();
  const router = useRouter();
  const toast = useToast();
  const { user, can, updateUser } = useAuth();
  const role = String(user?.roleName || "").toUpperCase();
  const isAdmin = role === "ADMIN";
  const canWriteFellows = can("education-fellows", "WRITE");

  const [profile, setProfile] = useState<Record<string, any> | null>(null);
  const [ldjcRecords, setLdjcRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [tabSlug, setTabSlug] = useState(
    requestedTabParam ? String(requestedTabParam) : "personal-details",
  );
  const [showPersonalDetailsForm, setShowPersonalDetailsForm] = useState(
    () => requestedEditParam === "1" || requestedCompleteParam === "1",
  );
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordError, setPasswordError] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  useEffect(() => {
    if (requestedTabParam) setTabSlug(String(requestedTabParam));
  }, [requestedTabParam]);

  useEffect(() => {
    if (requestedEditParam === "1" || requestedCompleteParam === "1") {
      setShowPersonalDetailsForm(true);
      // Consume the one-shot parameters so closing or leaving the profile
      // cannot reopen the modal from a stale route.
      router.setParams({ edit: "", complete: "" });
    }
  }, [requestedEditParam, requestedCompleteParam, router]);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const response = await api.get<{ success: boolean; data: Record<string, any> }>(
        "/api/users/profile",
      );
      const data = response.data;
      setProfile(data);
      if (data?.fellow?.id) {
        try {
          const detail = await api.get<{ success: boolean; data: Record<string, any> }>(
            `/api/fellows/${data.fellow.id}`,
          );
          if (detail?.success && detail.data) {
            setLdjcRecords(detail.data.ldjcRecords || []);
          }
        } catch (detailError) {
          console.error("Failed to load fellow details:", detailError);
        }
      } else {
        setLdjcRecords([]);
      }
    } catch (err) {
      setError(errorMessage(err, "Could not load your profile."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const isFellow = Boolean(profile?.fellow);
  const profileRoleName = profile?.role?.name || "";
  const tabs = isFellow ? FELLOW_TABS : getStaffProfileTabs(profileRoleName);
  const activeTab =
    tabs.find((tab) => tab.slug === tabSlug) ||
    tabs.find((tab) => tab.slug === "personal-details") ||
    tabs[0];

  const derived = useMemo(() => {
    if (!profile) return null;
    const fellow = profile.fellow || null;
    const fellowSchools = fellow?.schools
      ? fellow.schools.map((item: any) => item.school).filter(Boolean)
      : [];
    const afterSchoolCentres = fellow?.afterSchoolCentres
      ? fellow.afterSchoolCentres.map((item: any) => item.centre).filter(Boolean)
      : [];
    const fellowPrograms = fellow?.livelihoodPrograms
      ? fellow.livelihoodPrograms.map((item: any) => item.program).filter(Boolean)
      : [];
    const managedSchools = (profile.managedSchools || [])
      .map((item: any) => item.school)
      .filter(Boolean);
    const managedCentres = (profile.managedCentres || [])
      .map((item: any) => item.centre)
      .filter(Boolean);
    const managedPrograms = (profile.managedLivelihoodPrograms || [])
      .map((item: any) => item.program)
      .filter(Boolean);
    const assignedSchool = fellowSchools.length > 0 ? fellowSchools[0] : null;
    const avatarUrl = fellow?.avatar || profile.avatar || "";
    const personalDob = fellow?.dob || profile.dob;
    const personalGender = fellow?.gender || profile.gender;
    const personalAddress = fellow?.address || profile.address;
    const primaryPhone = profile.mobile || fellow?.phone || "";
    const personalProfile = {
      ...profile,
      mobile: primaryPhone,
      dob: personalDob,
      gender: personalGender,
      address: personalAddress,
      avatar: avatarUrl,
    };
    const canEditAssignments = isFellow
      ? role === "ADMIN" || (isProgramStaffRole(role) && canWriteFellows)
      : role === "ADMIN" && isProgramStaffRole(profileRoleName);
    return {
      avatarUrl,
      resolvedAvatar: resolveMediaUrl(avatarUrl),
      assignedSchool,
      fellowSchools,
      afterSchoolCentres,
      fellowPrograms,
      managedSchools,
      managedCentres,
      managedPrograms,
      primaryPhone,
      personalProfile,
      canEditAssignments,
    };
  }, [profile, isFellow, role, canWriteFellows, profileRoleName]);

  const closePasswordForm = () => {
    setShowPasswordForm(false);
    setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    setPasswordError("");
    setShowCurrentPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
  };

  const handleSavePersonalDetails = async (payload: Record<string, any>) => {
    if (!profile) throw new Error("Failed to update profile");
    try {
      const response = await api.patch<{ success: boolean; data?: Record<string, any> }>(
        "/api/users/profile",
        payload,
      );
      let updatedProfile = response.data;
      if (!response.success || !updatedProfile) {
        throw new Error("Failed to update profile");
      }
      if (String(payload.pincode || "").trim()) {
        try {
          const addressResponse = await api.patch<{ success: boolean; data?: Record<string, any> }>(
            "/api/users/profile",
            { address: payload.address },
          );
          if (addressResponse?.success && addressResponse.data) {
            updatedProfile = addressResponse.data;
          }
        } catch (addressError) {
          console.error("Pincode address sync failed:", addressError);
        }
      }
      setProfile(updatedProfile);
      await updateUser({
        name: updatedProfile.name,
        email: updatedProfile.email,
        avatar: updatedProfile.avatar || updatedProfile.fellow?.avatar || null,
        profileIncomplete: Boolean(updatedProfile.profileIncomplete),
        missingProfileFields: updatedProfile.missingProfileFields || [],
        ...(updatedProfile.fellow ? { fellowName: updatedProfile.fellow.name } : {}),
      });
      setShowPersonalDetailsForm(false);
      toast.success("Profile updated successfully!");
    } catch (err) {
      const message = errorMessage(err, "Failed to update profile");
      toast.error(message);
      throw err;
    }
  };

  const handleChangePassword = async () => {
    setPasswordError("");
    const { currentPassword, newPassword, confirmPassword } = passwordForm;
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError("All password fields are required.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirm password do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError("New password must be different from your current password.");
      return;
    }

    setPasswordSaving(true);
    try {
      const response = await api.patch<{ success: boolean; message?: string }>(
        "/api/users/profile/password",
        passwordForm,
      );
      toast.success(response.message || "Password changed successfully!");
      closePasswordForm();
    } catch (err) {
      setPasswordError(errorMessage(err, "An error occurred while changing your password."));
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleLdjcSaved = (updatedLdjc: any) => {
    setLdjcRecords((prev) => {
      const idx = prev.findIndex((sheet) => sheet.id === updatedLdjc.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = updatedLdjc;
        return copy;
      }
      return [updatedLdjc, ...prev];
    });
  };

  const handleLdjcDeleted = (ldjcId: string) => {
    setLdjcRecords((prev) => prev.filter((sheet) => sheet.id !== ldjcId));
  };

  if (loading && !profile) {
    return (
      <View style={styles.screen}>
        <LoadingState label="Loading profile..." />
      </View>
    );
  }

  if (!profile || !derived) {
    return (
      <View style={styles.screen}>
        <View style={{ padding: 16 }}>
          <ErrorNotice
            message={error || "Please log in to view your profile settings."}
            onRetry={() => void load()}
          />
        </View>
      </View>
    );
  }

  const missingFields = getMissingProfileFields(profile);
  const profileRoleCode = String(profile?.role?.name || "").toUpperCase();
  const roleLabel = formatRoleLabel(profile.role);
  const memberSince = formatDate(profile.createdAt);
  const emergencyContactName = profile.emergencyContactName || "";
  const emergencyContactPhone = profile.emergencyContactPhone || "";
  const username = profile.username || "";
  const frameworkPdfUrl = `${getApiBaseUrl()}/docs/Learning-Leadership-Progression-Framework.pdf`;

  return (
    <View style={styles.screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load(true);
            }}
            colors={[UI.primary]}
          />
        }
      >
        <View style={{ marginBottom: 16 }}>
          <Text style={styles.pageTitle}>My Profile</Text>
          <Text style={styles.pageSubtitle}>
            Account details, emergency contact, and placement at a glance.
          </Text>
          {missingFields.length > 0 ? (
            <View style={styles.incompleteBanner}>
              <View style={{ minWidth: 0 }}>
                <Text style={styles.incompleteTitle}>
                  Your personal details are incomplete
                </Text>
                <Text style={styles.incompleteText}>
                  Please fill in the mandatory personal details to finish setting up your
                  profile.
                </Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.completeNowButton}
                onPress={() => setShowPersonalDetailsForm(true)}
              >
                <Text style={styles.completeNowText}>Complete now</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        <View style={styles.identityCard}>
          <View style={styles.heroBlob} pointerEvents="none" />

          <View style={{ gap: 20 }}>
            <View style={{ alignItems: "center", gap: 16 }}>
              <TouchableOpacity
                activeOpacity={0.85}
                disabled={!derived.resolvedAvatar}
                onPress={() => setLightboxPhoto(derived.resolvedAvatar)}
                style={styles.avatarFrame}
              >
                <Avatar
                  src={derived.avatarUrl}
                  name={profile.name}
                  size={72}
                  backgroundColor="#e7e8e9"
                  color="#3d4945"
                />
              </TouchableOpacity>
              <View style={{ alignItems: "center" }}>
                <View style={styles.nameRow}>
                  <Text style={styles.profileName}>{profile.name}</Text>
                  <View style={styles.rolePill}>
                    <Text style={styles.rolePillText}>{roleLabel.toUpperCase()}</Text>
                  </View>
                </View>
                <View style={styles.contactRow}>
                  {profile.email ? (
                    <TouchableOpacity
                      activeOpacity={0.7}
                      style={styles.contactItem}
                      onPress={() => void Linking.openURL(`mailto:${profile.email}`)}
                    >
                      <MaterialIcons name="mail" size={16} color="#006857" />
                      <Text style={styles.contactText}>{profile.email}</Text>
                    </TouchableOpacity>
                  ) : null}
                  {derived.primaryPhone ? (
                    <TouchableOpacity
                      activeOpacity={0.7}
                      style={styles.contactItem}
                      onPress={() => void Linking.openURL(`tel:${derived.primaryPhone}`)}
                    >
                      <MaterialIcons name="call" size={16} color="#006857" />
                      <Text style={styles.contactText}>{derived.primaryPhone}</Text>
                    </TouchableOpacity>
                  ) : null}
                  {username ? (
                    <View style={styles.contactItem}>
                      <MaterialIcons name="alternate-email" size={16} color="#006857" />
                      <Text style={styles.contactText}>@{username}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>

            <View style={styles.heroButtons}>
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.editProfileButton}
                onPress={() => setShowPersonalDetailsForm(true)}
              >
                <MaterialIcons name="edit" size={18} color="#ffffff" />
                <Text style={styles.editProfileButtonText}>Edit Profile</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.surfaceButton}
                onPress={() => {
                  setPasswordError("");
                  setPasswordForm({
                    currentPassword: "",
                    newPassword: "",
                    confirmPassword: "",
                  });
                  setShowPasswordForm(true);
                }}
              >
                <MaterialIcons name="lock-reset" size={18} color="#191c1d" />
                <Text style={styles.surfaceButtonText}>Change Password</Text>
              </TouchableOpacity>
              {profileRoleCode === "FELLOW" ? (
                <TouchableOpacity
                  activeOpacity={0.75}
                  style={styles.surfaceButton}
                  onPress={() => setShowPdfModal(true)}
                >
                  <MaterialIcons name="book" size={18} color="#191c1d" />
                  <Text style={styles.surfaceButtonText}>Learning Framework</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          <View style={styles.summaryGrid}>
            <SummaryField icon="alternate-email" label="Username" value={username} sub={roleLabel} />
            <SummaryField
              icon="health-and-safety"
              label="Emergency Contact"
              value={emergencyContactName}
              sub={emergencyContactPhone || "Phone not provided"}
            />
            <SummaryField icon="call" label="Phone" value={derived.primaryPhone} />
            <SummaryField icon="mail" label="Email" value={profile.email} />
          </View>

          {isFellow ? (
            <View style={styles.detailsRow}>
              <Text style={styles.detailItem}>
                <Text style={styles.detailLabel}>District: </Text>
                {profile.district || profile.fellow?.address || "—"}
              </Text>
              <Text style={styles.detailItem}>
                <Text style={styles.detailLabel}>School: </Text>
                {derived.assignedSchool ? derived.assignedSchool.name : "Unassigned"}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 }}>
                <Text style={styles.detailLabel}>After School Centres: </Text>
                {derived.afterSchoolCentres.length > 0 ? (
                  derived.afterSchoolCentres.map((centre: any, index: number) => (
                    <React.Fragment key={centre.id}>
                      {index > 0 ? <Text style={styles.detailItem}>,</Text> : null}
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => router.push(`/centre/${centre.id}` as never)}
                      >
                        <Text style={styles.centreLink}>{centre.name}</Text>
                      </TouchableOpacity>
                    </React.Fragment>
                  ))
                ) : (
                  <Text style={styles.detailItem}>None</Text>
                )}
              </View>
              <Text style={styles.detailItem}>
                <Text style={styles.detailLabel}>Students: </Text>
                {profile.fellow?.students ? profile.fellow.students.length : 0}
              </Text>
              <Text style={styles.detailItem}>
                <Text style={styles.detailLabel}>Reports To: </Text>
                {profile.manager?.name
                  ? `${profile.manager.name}${
                      profile.manager.role
                        ? ` (${formatRoleLabel(profile.manager.role)})`
                        : ""
                    }`
                  : "No manager / top level"}
              </Text>
            </View>
          ) : (
            <View style={styles.detailsRow}>
              {profile.department ? (
                <Text style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Department: </Text>
                  {profile.department}
                </Text>
              ) : null}
              <Text style={styles.detailItem}>
                <Text style={styles.detailLabel}>Member since: </Text>
                {memberSince}
              </Text>
            </View>
          )}
        </View>

        <WebSelectField
          label="Profile section"
          labelVariant="selector"
          value={activeTab?.slug || "personal-details"}
          options={tabs.map((tab) => ({ value: tab.slug, label: tab.label }))}
          onChange={(value) => setTabSlug(value)}
          placeholder="Select section"
          searchable={false}
          presentation="sheet"
          containerStyle={{ marginBottom: 20 }}
        />

        {activeTab?.label === "Personal Details" ? (
          <FellowBasicDetailsView person={derived.personalProfile} />
        ) : null}

        {activeTab?.label === "Monthly Planner" ? (
          isFellow ? (
            <MonthlyPlanner fellowId={profile.fellow.id} />
          ) : (
            <MonthlyPlanner userId={profile.id} />
          )
        ) : null}

        {activeTab?.label === "Assignments" && profileRoleCode !== "ADMIN" ? (
          <FellowAssignmentsSection
            title="Assignments"
            isFellow={isFellow}
            fellowId={isFellow ? profile.fellow.id : null}
            userId={profile.id}
            schools={isFellow ? derived.fellowSchools : derived.managedSchools}
            centres={isFellow ? derived.afterSchoolCentres : derived.managedCentres}
            programs={isFellow ? derived.fellowPrograms : derived.managedPrograms}
            canEdit={derived.canEditAssignments}
            canEditLivelihoodPrograms={isFellow ? profileRoleCode === "ADMIN" : derived.canEditAssignments}
            onChanged={() => void load(true)}
          />
        ) : null}

        {activeTab?.label === "Team CheckIn" && !isFellow ? (
          <TeamCheckInSection
            userId={profile.id}
            memberName={profile.name}
            memberRole={profile.role}
            memberManagerId={profile.managerId}
          />
        ) : null}

        {isFellow && activeTab?.label === "LDJC" ? (
          <FellowLdjcSection
            variant="profile"
            fellowId={profile.fellow.id}
            records={ldjcRecords}
            canManage
            canFinalize={false}
            canDelete={isAdmin}
            onSaved={handleLdjcSaved}
            onDeleted={handleLdjcDeleted}
          />
        ) : null}

        {isFellow && activeTab?.label === "Observational Debrief Conversation" ? (
          <FellowDebriefSection
            variant="profile"
            paginate={false}
            fellowId={profile.fellow.id}
            canAdd={false}
            canDelete={false}
          />
        ) : null}

        {isFellow && activeTab?.label === "Engagement Survey" ? (
          <FellowSurveysSection
            kind="ENGAGEMENT"
            variant="profile"
            allowFill
            fellowId={profile.fellow.id}
            fellowName={profile.fellow?.name || profile.name}
          />
        ) : null}

        {isFellow && activeTab?.label === "Post Fellowship Survey" ? (
          <FellowSurveysSection
            kind="POST_FELLOWSHIP"
            variant="profile"
            allowFill
            fellowId={profile.fellow.id}
            fellowName={profile.fellow?.name || profile.name}
          />
        ) : null}

        {isFellow && activeTab?.label === "Individual Feedback Tracking" ? (
          <IndividualFeedbackSection fellowId={profile.fellow.id} canManage={false} />
        ) : null}
      </ScrollView>

      {showPersonalDetailsForm ? (
        <PersonalDetailsForm
          visible
          title="Edit Personal Details"
          subtitle={profile.name}
          icon="edit"
          person={derived.personalProfile}
          avatarUploadUrl={`/api/users/${profile.id}/avatar`}
          onClose={() => setShowPersonalDetailsForm(false)}
          onSubmit={handleSavePersonalDetails}
          showEmployment
          canEditDepartment={false}
          canEditReporting={false}
          canEditExit={false}
          readOnlyManagerName={profile.manager?.name || "No manager / top level"}
          onAvatarUpdated={(url) => {
            setProfile((prev) =>
              prev
                ? {
                    ...prev,
                    avatar: url,
                    fellow: prev.fellow ? { ...prev.fellow, avatar: url } : prev.fellow,
                  }
                : prev,
            );
            void updateUser({ avatar: url });
          }}
        />
      ) : null}

      {showPasswordForm ? (
        <WebModal
          visible
          title="Change Password"
          subtitle={profile.email || undefined}
          icon="lock-reset"
          onClose={closePasswordForm}
          footer={
            <View style={{ gap: 8 }}>
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={passwordSaving}
                onPress={() => void handleChangePassword()}
                style={[styles.passwordSubmitButton, passwordSaving && { opacity: 0.6 }]}
              >
                <Text style={styles.passwordSubmitText}>
                  {passwordSaving ? "Saving..." : "Change Password"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.75}
                disabled={passwordSaving}
                onPress={closePasswordForm}
                style={styles.passwordCancelButton}
              >
                <Text style={styles.passwordCancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          }
        >
          <View style={{ gap: 16 }}>
            <PasswordInput
              label="Current Password"
              required
              value={passwordForm.currentPassword}
              onChangeText={(currentPassword) =>
                setPasswordForm((f) => ({ ...f, currentPassword }))
              }
              show={showCurrentPassword}
              onToggleShow={() => setShowCurrentPassword((v) => !v)}
            />
            <PasswordInput
              label="New Password"
              required
              value={passwordForm.newPassword}
              onChangeText={(newPassword) => setPasswordForm((f) => ({ ...f, newPassword }))}
              show={showNewPassword}
              onToggleShow={() => setShowNewPassword((v) => !v)}
              hint="At least 8 characters."
            />
            <PasswordInput
              label="Confirm Password"
              required
              value={passwordForm.confirmPassword}
              onChangeText={(confirmPassword) =>
                setPasswordForm((f) => ({ ...f, confirmPassword }))
              }
              show={showConfirmPassword}
              onToggleShow={() => setShowConfirmPassword((v) => !v)}
            />
            {passwordError ? (
              <View style={styles.passwordErrorBox}>
                <Text style={styles.passwordErrorText}>{passwordError}</Text>
              </View>
            ) : null}
          </View>
        </WebModal>
      ) : null}

      <PdfViewerModal
        visible={showPdfModal}
        onClose={() => setShowPdfModal(false)}
        pdfUrl={frameworkPdfUrl}
        title="Learning & Leadership Progression Framework"
      />

      <PhotoLightbox
        visible={Boolean(lightboxPhoto)}
        src={lightboxPhoto}
        alt="Profile photo"
        onClose={() => setLightboxPhoto(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 16, paddingBottom: 40 },
  pageTitle: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "700",
    letterSpacing: -0.24,
    color: "#191c1d",
  },
  pageSubtitle: {
    fontSize: 14,
    lineHeight: 22,
    fontWeight: "500",
    color: "#3d4945",
    marginTop: 4,
  },
  incompleteBanner: {
    marginTop: 12,
    flexDirection: "column",
    justifyContent: "space-between",
    gap: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#fde68a",
    backgroundColor: "#fffbeb",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  incompleteTitle: { fontSize: 14, fontWeight: "700", color: "#78350f" },
  incompleteText: { fontSize: 12, lineHeight: 17, color: "#92400e", marginTop: 2 },
  completeNowButton: {
    alignSelf: "flex-start",
    borderRadius: 999,
    backgroundColor: "#d97706",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  completeNowText: { color: "#ffffff", fontSize: 12, fontWeight: "700" },
  identityCard: {
    marginBottom: 24,
    overflow: "hidden",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#f3f4f5",
    backgroundColor: "#ffffff",
    padding: 16,
    shadowColor: "#191c1d",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  heroBlob: {
    position: "absolute",
    top: -60,
    right: -60,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: "rgba(0,104,87,0.05)",
  },
  avatarFrame: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 4,
    borderColor: "#f8f9fa",
    backgroundColor: "#e7e8e9",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    shadowColor: "#191c1d",
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  nameRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  profileName: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "700",
    letterSpacing: -0.24,
    color: "#191c1d",
    textTransform: "capitalize",
  },
  rolePill: {
    borderRadius: 999,
    backgroundColor: "#7cf8da",
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  rolePillText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: "#00201a",
  },
  contactRow: {
    marginTop: 8,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    columnGap: 16,
    rowGap: 4,
  },
  contactItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: "100%",
  },
  contactText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#3d4945",
    flexShrink: 1,
  },
  heroButtons: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  editProfileButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 999,
    backgroundColor: "#006857",
    paddingHorizontal: 16,
    paddingVertical: 8,
    shadowColor: "#006857",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  editProfileButtonText: { fontSize: 14, fontWeight: "600", color: "#ffffff" },
  surfaceButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    backgroundColor: "#edeeef",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  surfaceButtonText: { fontSize: 14, fontWeight: "500", color: "#191c1d" },
  summaryGrid: {
    marginTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#edeeef",
    paddingTop: 16,
    gap: 10,
  },
  summaryField: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(188,202,196,0.2)",
    backgroundColor: "rgba(243,244,245,0.4)",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  summaryLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  summaryLabel: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: "#3d4945",
  },
  summaryValue: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "600",
    color: "#191c1d",
  },
  summaryValueEmpty: {
    fontStyle: "italic",
    fontWeight: "500",
    color: "rgba(61,73,69,0.8)",
  },
  summarySub: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
    color: "#3d4945",
  },
  detailsRow: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    columnGap: 16,
    rowGap: 6,
  },
  detailItem: {
    fontSize: 12,
    lineHeight: 17,
    color: "#3d4945",
  },
  detailLabel: { fontWeight: "600", color: "#191c1d" },
  centreLink: { fontSize: 12, lineHeight: 17, color: "#006857" },
  passwordLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    color: "#3d4945",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  passwordInput: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: "#bccac4",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    paddingRight: 44,
    fontSize: 14,
    color: "#191c1d",
    backgroundColor: "#ffffff",
  },
  eyeButton: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  passwordHint: {
    fontSize: 11,
    lineHeight: 15,
    color: "#3d4945",
    marginTop: 6,
  },
  passwordErrorBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(186,26,26,0.2)",
    backgroundColor: "rgba(186,26,26,0.05)",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  passwordErrorText: { fontSize: 11, lineHeight: 15, fontWeight: "500", color: "#ba1a1a" },
  passwordSubmitButton: {
    height: 40,
    borderRadius: 999,
    backgroundColor: "#006857",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  passwordSubmitText: { fontSize: 14, fontWeight: "600", color: "#ffffff" },
  passwordCancelButton: {
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#bccac4",
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  passwordCancelText: { fontSize: 14, fontWeight: "600", color: "#191c1d" },
});
