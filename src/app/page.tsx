import { WorkspaceEntrance } from "@/features/home/components/workspace-entrance";

export default function HomePage() {
  return <WorkspaceEntrance directMail={!!(process.env.RESEND_API_KEY && process.env.CONTACT_FROM)} />;
}
