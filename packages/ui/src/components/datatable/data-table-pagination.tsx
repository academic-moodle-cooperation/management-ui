import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";

import { useI18n } from "@oc-mui/i18n";

import { Button, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui";

import type { Table } from "@tanstack/react-table";

interface DataTablePaginationProps<TData> {
  table: Table<TData>;
  goToFirstPage?: () => void;
  goToNextPage?: () => void;
  goToPreviousPage?: () => void;
  goToLastPage?: () => void;
  canPreviousPage?: boolean;
  canNextPage?: boolean;
  pageIndex?: number;
  totalRows?: number;
  setPageSize?: (pageSize: number) => void;
  pageSize?: number;
}

export function DataTablePagination<TData>({
  table,
  goToFirstPage,
  goToNextPage,
  goToPreviousPage,
  goToLastPage,
  canPreviousPage,
  canNextPage,
  pageIndex,
  totalRows,
  setPageSize,
  pageSize,
}: DataTablePaginationProps<TData>) {
  const { t } = useI18n();

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-2 py-4">
      {/*
        The condition used to be `!totalRows`, which showed the counter only
        when there was nothing to count — and, because this row is
        `justify-between` with a single remaining child, left the page controls
        stranded on the left. `!== undefined` keeps the informative "0 rows
        total" for genuinely empty tables while showing real counts.
      */}
      {totalRows !== undefined && (
        <div className="flex-1 whitespace-nowrap text-sm text-muted-foreground">
          {totalRows} {t("pagination.rows")} {t("pagination.total")}.
        </div>
      )}
      <div className="ml-auto flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-3 sm:w-auto lg:gap-x-8">
        <div className="flex items-center space-x-2">
          <p className="hidden whitespace-nowrap text-sm font-normal sm:block">
            {t("pagination.entriesPage")}
          </p>
          <Select
            value={`${pageSize ? pageSize : table.getState().pagination.pageSize}`}
            onValueChange={(pageSize) => {
              typeof setPageSize === "function"
                ? setPageSize(Number(pageSize))
                : table.setPageSize(Number(pageSize));
              typeof goToFirstPage === "function" && goToFirstPage();
            }}
          >
            <span className="sr-only">{t("pagination.selectEntriesPage")}</span>

            <SelectTrigger className="h-8 w-[70px]">
              <SelectValue
                placeholder={pageSize ? pageSize : table.getState().pagination.pageSize}
              />
            </SelectTrigger>
            <SelectContent side="top">
              {[10, 20, 30, 40, 50].map((pageSize) => (
                <SelectItem key={pageSize} value={`${pageSize}`}>
                  {pageSize}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex min-w-[100px] items-center justify-center whitespace-nowrap text-sm font-normal">
          {t("pagination.page")}{" "}
          {pageIndex !== undefined ? pageIndex + 1 : table.getState().pagination.pageIndex + 1}{" "}
          {/* An empty table has no pages, and `getPageCount()` reports -1 for that. */}
          {t("pagination.of")} {Math.max(table.getPageCount(), 1)}
        </div>
        {/* `gap`, not `space-x`: that leaves a margin behind the last visible
            button when the first/last page buttons are hidden. */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            className="hidden w-8 h-8 p-0 has-[>svg]:px-3 lg:flex"
            onClick={
              typeof goToFirstPage === "function" ? goToFirstPage : () => table.setPageIndex(0)
            }
            disabled={
              canPreviousPage !== undefined ? !canPreviousPage : !table.getCanPreviousPage()
            }
          >
            <span className="sr-only">{t("pagination.goToFirstPage")}</span>
            <ChevronsLeft className="w-4 h-4" />
          </Button>
          <Button
            variant="outline"
            className="w-8 h-8 p-0 has-[>svg]:px-3"
            onClick={
              typeof goToPreviousPage === "function" ? goToPreviousPage : () => table.previousPage()
            }
            disabled={
              canPreviousPage !== undefined ? !canPreviousPage : !table.getCanPreviousPage()
            }
          >
            <span className="sr-only">{t("pagination.goToPreviousPage")}</span>
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <Button
            variant="outline"
            className="w-8 h-8 p-0 has-[>svg]:px-3"
            onClick={typeof goToNextPage === "function" ? goToNextPage : () => table.nextPage()}
            disabled={canNextPage !== undefined ? !canNextPage : !table.getCanNextPage()}
          >
            <span className="sr-only">{t("pagination.goToNextPage")}</span>
            <ChevronRight className="w-4 h-4" />
          </Button>
          <Button
            variant="outline"
            className="hidden w-8 h-8 p-0 has-[>svg]:px-3 lg:flex"
            onClick={
              typeof goToLastPage === "function"
                ? goToLastPage
                : () => table.setPageIndex(table.getPageCount() - 1)
            }
            disabled={canNextPage !== undefined ? !canNextPage : !table.getCanNextPage()}
          >
            <span className="sr-only">{t("pagination.goToLastPage")}</span>
            <ChevronsRight className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

{
  /* <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              onClick={() =>
                setPageIndex((page: number) => (page === 0 ? 0 : page - 1))
              }
              unselectable={
                !canPreviousPage(
                  pageIndex || table.getState().pagination.pageIndex,
                  table.getPageCount()
                )
                  ? "on"
                  : "off"
              }
            />
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#">1</PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#" isActive>
              2
            </PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationEllipsis />
          </PaginationItem>
          <PaginationItem>
            <PaginationNext
              onClick={() => {
                setPageIndex((page: number) => page + 1);
              }}
              unselectable={
                !canNextPage(
                  pageIndex || table.getState().pagination.pageIndex,
                  table.getPageCount()
                )
                  ? "on"
                  : "off"
              }
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination> */
}
