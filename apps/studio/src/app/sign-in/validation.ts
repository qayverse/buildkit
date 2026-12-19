export type Values = {
  email: string;
  password: string;
  repeat: string;
  token: string;
};
export type Screen = "login" | "signup" | "forgot" | "reset" | "verify";
export type Errors = Partial<Record<keyof Values, string>>;
export function validate(values: Values, step: Screen): Errors {
  const errors: Errors = {};
  const email = values.email.trim();
  if (!email) errors.email = "Enter your email address.";
  else if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    errors.email = "Enter a valid email address, like you@company.com.";
  if (
    (step === "verify" || step === "reset") &&
    !/^\d{6,10}$/.test(values.token)
  )
    errors.token = "Enter the 6–10 digit code from your email.";
  const fresh = step === "signup" || step === "reset";
  if (fresh || step === "login") {
    if (!values.password)
      errors.password = fresh
        ? "Create a password with at least 12 characters."
        : "Enter your password.";
    else if (
      values.password.length > 128 ||
      (fresh && values.password.length < 12)
    )
      errors.password = fresh
        ? "Use between 12 and 128 characters."
        : "Use no more than 128 characters.";
  }
  if (fresh) {
    if (!values.repeat) errors.repeat = "Re-enter your password to confirm it.";
    else if (values.password !== values.repeat)
      errors.repeat = "Passwords don’t match. Check both fields.";
  }
  return errors;
}
