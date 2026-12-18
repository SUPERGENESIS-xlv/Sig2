import type { Metadata } from "next";
import FairyLandEditor from "./FairyLandEditor";

export const metadata: Metadata = {
  title: "Fairy Land Editor | ChartUI",
  description: "Local Fairy chat color, reader preview, and measured motion editor.",
};

export default function FairyLandPage() {
  return <FairyLandEditor />;
}
