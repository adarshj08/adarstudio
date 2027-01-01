import { getImageProps } from "next/image";
import { WorkspaceEntrance } from "@/features/home/components/workspace-entrance";

export default function HomePage() {
  const {props}=getImageProps({src:"/workspace/sage-cloth.png",width:410,height:326,alt:""});
  return <WorkspaceEntrance clothURL={props.src} directMail={!!(process.env.RESEND_API_KEY && process.env.CONTACT_FROM)} />;
}
