import FinanceViewShell from "@/components/finance/FinanceViewShell";

export const dynamic = "force-dynamic";

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  return <FinanceViewShell initialView="tracker" searchParams={params} />;
}
