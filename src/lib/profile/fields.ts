import { timeZone } from "@/i18n/config";

export const profileGenders = ["FEMALE", "MALE", "OTHER"] as const;
type Gender = (typeof profileGenders)[number];

export type ProfileValues = {
  username: string;
  name: string;
  dateOfBirth: string;
  gender: Gender | "";
  version: number;
};

export type ProfileState = {
  status: "idle" | "changed" | "invalid" | "conflict" | "stale" | "failed";
  field?: "username" | "name" | "dateOfBirth" | "gender";
  saved?: ProfileValues;
};

export function localCalendarDate() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format();
}

export function ageOnDate(birthDate: string, onDate: string) {
  if (!birthDate || birthDate > onDate) return null;
  const years = Number(onDate.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return years - Number(onDate.slice(5) < birthDate.slice(5));
}
