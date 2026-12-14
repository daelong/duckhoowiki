import type { Metadata } from "next";
import { CatalogPage } from "../../components/catalog/catalog-page";

export const metadata: Metadata = { title: "작품 검색", robots: { index: false, follow: true } };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <CatalogPage path="/search" search={await searchParams} />;
}
