import { useFormatter, useTranslations } from "next-intl";
import Link from "@/components/route-link";
import { calendarDate, type ProfileField } from "@/lib/story/fields";
import { profilePersonalFields, profileTextLimits, type ProfileAccount, type ProfileRevision } from "@/lib/story/profile-values";
import type { EditValue, ProfileEditField } from "./home-edit-model";
import styles from "./home-inline-editor.module.css";

const accountFields = ["fullName", "gender", "dateOfBirth", "zodiac"] as const;

export function HomeProfilePanel({ account, draft, change }: {
  account: ProfileAccount;
  draft: ProfileRevision;
  change: (field: ProfileEditField, value: EditValue, at: number, typing?: boolean) => void;
}) {
  const story = useTranslations("story");
  const t = useTranslations("homeEdit");
  const formatter = useFormatter();
  const canShowPhotos = Boolean(draft.detailImage1Id && draft.detailImage2Id);
  const publicLabel = (field: ProfileField, disabled = false, compact = false) => (
    <label className={styles.profileVisibility}>
      <input type="checkbox" checked={draft.publicFields.includes(field)} disabled={disabled}
        aria-label={compact ? t("showProfileField", { field: story(field) }) : undefined}
        aria-describedby={disabled ? "profile-photos-required" : undefined}
        onChange={(event) => change(`public_${field}`, event.currentTarget.checked, event.timeStamp, false)} />
      {compact ? t("profileFieldShown") : t("showProfileField", { field: story(field) })}
    </label>
  );
  const valueFor = (field: keyof ProfileAccount["details"]) => {
    const value = account.details[field];
    if (!value) return t("emptyProfileField");
    if (field === "dateOfBirth") return formatter.dateTime(calendarDate(value), { dateStyle: "medium", timeZone: "UTC" });
    if (field === "gender") return story(value === "MALE" ? "male" : value === "FEMALE" ? "female" : "other");
    return field === "zodiac" ? story(value) : value;
  };
  return (
    <div className={styles.memoryFields} data-lenis-prevent>
      <label className={styles.field}>{story("displayName")}
        <input maxLength={profileTextLimits.displayName} value={draft.displayName} placeholder={account.fallbackName}
          onChange={(event) => change("profile_displayName", event.currentTarget.value, event.timeStamp)} />
      </label>
      <label className={styles.field}>{story("intro")}
        <textarea maxLength={profileTextLimits.intro} rows={3} value={draft.intro}
          onChange={(event) => change("profile_intro", event.currentTarget.value, event.timeStamp)} />
      </label>
      <fieldset className={styles.memoryFields}>
        <legend>{story("profileVisibility")}</legend>
        {profilePersonalFields.map((field) => <div key={field} className={styles.profileField}>
          <label className={styles.field}>{story(field)}
            <input maxLength={profileTextLimits[field]} value={draft[field]}
              onChange={(event) => change(`profile_${field}`, event.currentTarget.value, event.timeStamp)} />
          </label>
          {publicLabel(field, false, true)}
        </div>)}
        {accountFields.map((field) => <div key={field} className={styles.profileField}>
          <div className={styles.profileAccountValue}><span>{story(field)}</span><span>{valueFor(field)}</span></div>
          {publicLabel(field, false, true)}
        </div>)}
        <Link href="/manage/profile">{t("editAccountProfile")}</Link>
        {publicLabel("detailImages", !canShowPhotos && !draft.publicFields.includes("detailImages"))}
        {!canShowPhotos && <p id="profile-photos-required">{t("profilePhotosRequired")}</p>}
        <Link href="/manage/profile/story">{t("editProfilePhotos")}</Link>
      </fieldset>
    </div>
  );
}
