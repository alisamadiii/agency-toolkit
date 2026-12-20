import { Main } from "@/components/page/Main";
import { PageTitle } from "@/components/ui";
import { AutoRefresh } from "@/components/page/AutoRefresh";
import { SubmitButton } from "@/components/page/SubmitButton";
import { connectionStates, getSettings, runNowState } from "@/lib/data";
import { paidLast30 } from "@/lib/visibility-data";
import { runNow } from "@/app/actions/settings";
import { signOut } from "@/app/sign-in/actions";
import { Fields, PasswordRow, Row, Section } from "./fields";

export const metadata = { title: "Settings · SEO Team" };

/** "Florida time" from America/New_York is a guess the owner can read; the city of the zone is plainer. */
const zoneWords = (tz: string) => `${tz.split("/").pop()!.replace(/_/g, " ")} time`;

export default async function SettingsPage() {
  const [s, c, run, spent] = await Promise.all([getSettings(), connectionStates(), runNowState(), paidLast30()]);
  const running = run?.status === "waiting" || run?.status === "running";
  const when = (d: Date) => d.toLocaleString("en-US", { timeZone: s.timeZone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const runSub = running ? "The team is working. Numbers, the Google profile, Fixer and Claude. This page updates by itself."
    : run?.status === "failed" ? `! Last run stopped: ${run.error ?? "unknown error"}`
    : run ? `Last run started ${when(run.createdAt)}. Every morning it runs by itself.` : "Runs the morning check now, for testing. Every morning it runs by itself.";
  const state = (name: string, notYet: string) => {
    const x = c[name];
    if (!x) return { text: "! Not connected", className: "text-warn", sub: notYet };
    return x.ok ? { text: "✓ Connected", className: "text-good", sub: x.detail ?? "" } : { text: "! Not connected", className: "text-warn", sub: x.detail ?? notYet };
  };
  const google = state("google", "Run pnpm google:connect, then put the token on the worker");
  const claude = state("claude", "Set ANTHROPIC_API_KEY on the worker");
  const seo = state("dataforseo", "AI answers and Backlinks, once a week");
  const seoSub = `${seo.sub}${seo.sub ? " · " : ""}$${spent.toFixed(2)} spent in the last 30 days`;
  const gh = state("github", "Set GITHUB_TOKEN on the worker (read only)");
  const business = state("business", "Run pnpm google:connect --business, then put the token on the worker");
  return (
    <Main crumbs={[{ label: "SEO Team", href: "/" }, { label: "Settings" }]}>
      <PageTitle lead="Choose when the team works and where the report goes. Changes save by themselves.">Settings</PageTitle>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,440px),1fr))] items-start gap-5">
        <Fields reportTime={s.reportTime.slice(0, 5)} zone={zoneWords(s.timeZone)} toDiscord={s.toDiscord} toEmail={s.toEmail} weekday={s.localWeekday} blogs={s.weeklyBlogs} />
        <Section title="Connections" order="order-2">
          <Row name="Google account" sub={c.google?.ok ? "Search Console and Analytics, read only" : google.sub}><span className={`text-[13px] ${google.className}`}>{google.text}</span></Row>
          <Row name="Google Business Profile" sub={business.sub}><span className={`text-[13px] ${business.className}`}>{business.text}</span></Row>
          <Row name="Claude API" sub={claude.sub}><span className={`text-[13px] ${claude.className}`}>{claude.text}</span></Row>
          <Row name="GitHub" sub={gh.sub}><span className={`text-[13px] ${gh.className}`}>{gh.text}</span></Row>
          <Row name="DataForSEO" sub={seoSub}><span className={`text-[13px] ${seo.className}`}>{seo.text}</span></Row>
        </Section>
        <Section title="The daily check" order="order-5">
          <Row name="Run the daily check now" sub={runSub}>
            {running ? <span role="status" className="text-[13px] text-text-soft">Running<AutoRefresh /></span>
              : <form action={runNow}><SubmitButton className="btn btn-primary" busyText="Starting…">Run now</SubmitButton></form>}
          </Row>
        </Section>
        <Section title="Safety" order="order-4">
          <Row name="You approve everything" sub="The team can never publish without you"><span className="text-[13px] text-good">✓ Always on</span></Row>
          <PasswordRow />
          <Row name="Sign out" sub="Signs out this browser">
            <form action={signOut}><SubmitButton className="btn btn-secondary">Sign out</SubmitButton></form>
          </Row>
        </Section>
      </div>
    </Main>
  );
}
