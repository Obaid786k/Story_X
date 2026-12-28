import type { Metadata } from "next";
import { Suspense } from "react";
import { ReadPage } from "@/components/reader/Reader";

export const metadata: Metadata = { title: "Read" };

export default function Page() {
  return (
    <Suspense>
      <ReadPage />
    </Suspense>
  );
}
