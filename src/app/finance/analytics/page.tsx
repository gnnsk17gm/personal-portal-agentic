import FinanceViewShell from "@/components/finance/FinanceViewShell";

export const dynamic = "force-dynamic";

export default async function FinanceAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  return <FinanceViewShell initialView="analytics" searchParams={params} />;
}
