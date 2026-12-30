import type { Metadata } from "next";
import { BundleForm } from "@/components/bundle-form";

export const metadata: Metadata = { title: "Bundle Launcher" };
export default function BundlePage() { return <BundleForm />; }
