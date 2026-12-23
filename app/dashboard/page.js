import Dashboard from "../../components/Dashboard";
import vercelConfig from "../../vercel.json";
import { cronScheduleFrom } from "../../lib/overview-stats.mjs";

export const metadata = {
  title: "Dashboard · DukanDarpan",
  description: "Your rank on Google Maps, who is beating you, and what to fix.",
};

// The daily check's schedule, so the Overview can say when the next one runs (null if vercel.json has none).
const CRON_SCHEDULE = cronScheduleFrom(vercelConfig);

export default function DashboardPage() {
  return <Dashboard cronSchedule={CRON_SCHEDULE} />;
}
