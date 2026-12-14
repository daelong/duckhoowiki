import { catalogQueryLimit, workTypeLabels, type WorkType } from "../../lib/work-catalog";

export function SearchForm({
  action = "/search",
  query = "",
  type,
  showType = false,
}: {
  action?: "/search" | "/works";
  query?: string;
  type?: WorkType;
  showType?: boolean;
}) {
  return (
    <form action={action} method="get" role="search" className="flex max-w-3xl flex-wrap gap-2.5">
      <div className={showType ? "min-w-0 grow basis-full sm:basis-52" : "min-w-0 grow basis-36"}>
        <label htmlFor="work-query" className="sr-only">작품 검색</label>
        <input
          id="work-query"
          name="q"
          type="search"
          maxLength={catalogQueryLimit}
          defaultValue={query}
          placeholder="작품 제목 또는 별칭"
          className="min-h-12 w-full rounded-lg border border-rule bg-surface px-4 text-base placeholder:text-muted"
        />
      </div>
      {showType && (
        <div className="grow sm:grow-0">
          <label htmlFor="work-type" className="sr-only">작품 유형</label>
          <select
            id="work-type"
            name="type"
            defaultValue={type ?? ""}
            className="min-h-12 w-full rounded-lg border border-rule bg-surface px-3"
          >
            <option value="">모든 유형</option>
            {Object.entries(workTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      )}
      <button type="submit" className="min-h-12 rounded-lg bg-accent px-6 font-semibold text-white hover:bg-ink">
        검색
      </button>
    </form>
  );
}
