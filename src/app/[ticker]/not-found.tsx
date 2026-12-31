import type { Metadata } from "next";
import CompanyMissing from "@/components/CompanyMissing";

export const metadata: Metadata = { title: "Bolag saknas — Thesis" };

export default function CompanyNotFound() {
  return <CompanyMissing title="Bolaget hittades inte" />;
}
