import { Emoji } from "@/components/controls";
import { Hero, Main } from "@/components/page/Main";
import { connectionStates, getSettings } from "@/lib/data";
import { signOut } from "@/app/sign-in/actions";
import { Fields, PasswordRow, Row, Section } from "./fields";

export const metadata = { title: "Settings · SEO Team" };

/** "Florida time" from America/New_York is a guess the owner can read; the city of the zone is plainer. */
const zoneWords = (tz: string) => `${tz.split("/").pop()!.replace(/_/g, " ")} time`;

export default async function SettingsPage() {
  const [s, c] = await Promise.all([getSettings(), connectionStates()]);
  const state = (name: string, notYet: string) => {
    const x = c[name];
    if (!x) return { text: "! Not connected", className: "text-amber", sub: notYet };
    return x.ok ? { text: "✓ Connected", className: "text-green", sub: x.detail ?? "" } : { text: "! Not connected", className: "text-amber", sub: x.detail ?? notYet };
  };
  const google = state("google", "Run pnpm google:connect, then put the token on the worker");
  const claude = state("claude", "Set CLAUDE_CODE_OAUTH_TOKEN on the worker");
  const seo = state("dataforseo", "Atlas uses it for Maps rankings");
  const gh = state("github", "Set GITHUB_TOKEN on the worker (read only)");
  return (
    <Main title="Your dashboard">
      <Hero icon={<Emoji name="settings" size={84} />} title="Settings" lead="Choose when the team works and where the report goes." />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,440px),1fr))] items-start gap-x-6 gap-y-7">
        <Fields reportTime={s.reportTime.slice(0, 5)} zone={zoneWords(s.timeZone)} toDiscord={s.toDiscord} toEmail={s.toEmail} weekday={s.localWeekday} blogs={s.weeklyBlogs} />
        <Section title="Connections" order="order-2">
          <Row name="Google account" sub={c.google?.ok ? "Search Console and Analytics, read only" : google.sub}><span className={google.className}>{google.text}</span></Row>
          <Row name="Claude on your VPS" sub={claude.sub}><span className={claude.className}>{claude.text}</span></Row>
          <Row name="GitHub" sub={gh.sub}><span className={gh.className}>{gh.text}</span></Row>
          <Row name="DataForSEO" sub={seo.sub}><span className={seo.className}>{seo.text}</span></Row>
        </Section>
        <Section title="Safety" order="order-4">
          <Row name="You approve everything" sub="The team can never publish without you"><span className="text-green">✓ Always on</span></Row>
          <PasswordRow />
          <Row name="Sign out" sub="Signs out this browser">
            <form action={signOut}><button className="press min-h-[46px] rounded-[23px] bg-button-quiet px-5 font-medium text-white">Sign out</button></form>
          </Row>
        </Section>
      </div>
    </Main>
  );
}
