export type AuthFormState = {
  status:
    | "idle"
    | "invalid"
    | "throttled"
    | "failed"
    | "sent"
    | "changed"
    | "conflict"
    | "stale";
  email?: string;
};
