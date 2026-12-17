import { SignInForm } from "./form";

export const metadata = { title: "Sign in · SEO Team" };

export default function SignInPage() {
  return (
    <div className="flex min-h-dvh bg-page px-5 py-10">
      <SignInForm />
    </div>
  );
}
