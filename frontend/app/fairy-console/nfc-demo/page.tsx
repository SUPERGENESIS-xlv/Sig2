import type { Metadata } from "next";
import NfcReceiptDemo from "./NfcReceiptDemo";

export const metadata: Metadata = {
  title: "Fairy NFC/RFID Receipt Demo | ChartUI",
  description: "Local-only NFC and RFID reader display-mode demo.",
};

export default function NfcReceiptDemoPage() {
  return <NfcReceiptDemo />;
}
