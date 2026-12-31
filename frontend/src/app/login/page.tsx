import LoginOtp from "../../components/pages/LoginOtp";
import LoginPassword from "../../components/pages/LoginPassword";

export default function LoginPage() {
  return process.env.NEXT_PUBLIC_OTP_AUTH_ENABLED === "true" ? <LoginOtp /> : <LoginPassword />;
}
