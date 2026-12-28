import type { Metadata } from "next";
import { StoryPage } from "@/components/Home";

export const metadata: Metadata = { title: "Story" };
export default function Page() {
  return <StoryPage />;
}
