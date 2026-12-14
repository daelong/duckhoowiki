import type { Metadata } from "next";
import { CatalogPage } from "../../components/catalog/catalog-page";

export const metadata: Metadata = { title: "작품 목록" };

export default async function WorksPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <CatalogPage path="/works" search={await searchParams} />;
}
