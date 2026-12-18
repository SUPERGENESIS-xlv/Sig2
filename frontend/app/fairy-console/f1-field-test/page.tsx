import type { Metadata } from "next";
import F1FieldTest from "./F1FieldTest";

export const metadata: Metadata = {
  title: "F1 Field Test | ChartUI",
  description:
    "Local F1-style handling simulation and dual-constructor championship retest.",
};

export default function F1FieldTestPage() {
  return <F1FieldTest />;
}
