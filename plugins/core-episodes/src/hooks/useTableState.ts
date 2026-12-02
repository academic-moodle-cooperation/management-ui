import { useReducer, useMemo, useCallback, useEffect } from "react";

import { atomWithStorage, useAtomValue, useSetAtom } from "@oc-mui/store";
import type { OnChangeFn, SortingState, VisibilityState } from "@oc-mui/ui/components";
import { logger } from "@oc-mui/utils";

export interface TableBaseState {
  pageIndex: number;
  pageSize: number;
  queryFilter?: string | undefined;
  sidebarOpen: boolean;
}

export interface TableAction {
  type: string;
  payload?: unknown;
}

/**
 * Hook to manage table pagination and filtering state.
 *
 * `columnVisibilityScope` keeps the user's show/hide choices apart per view
 * (e.g. the episodes list and gallery layouts each remember their own). It is
 * appended to the storage key; leaving it out keeps the unscoped key.
 */
export function useTableState<State extends TableBaseState, Action extends TableAction>(
  initialState: State,
  reducer: (state: State, action: Action) => State,
  appName: string,
  columnVisibilityScope?: string,
) {
  // Initialize state with reducer
  const [state, dispatch] = useReducer(reducer, initialState);

  // Define atoms for persistent sorting and column visibility
  const sortingAtomKey = `${appName}_sorting`;
  const columnVisibilityAtomKey = columnVisibilityScope
    ? `${appName}_${columnVisibilityScope}_columnVisibility`
    : `${appName}_columnVisibility`;

  // Create atoms for storage. The visibility atom starts EMPTY on purpose:
  // its value is merged over the config's per-view visibility defaults as
  // "the user's own choices", so a non-empty initial value would count as a
  // choice the user never made and pin columns against the config (#373
  // found this via the old `{ title: true }` seed).
  // `getOnInit` reads the stored value on the first render; without it both
  // atoms start at their initial value and the table repaints once mounted.
  const sortingAtom = useMemo(
    () => atomWithStorage<SortingState>(
        sortingAtomKey,
        [{ id: "startDate", desc: true }],
        undefined,
        { getOnInit: true },
      ),
    [sortingAtomKey],
  );

  const columnVisibilityAtom = useMemo(
    () => atomWithStorage<VisibilityState>(columnVisibilityAtomKey, {} as VisibilityState, undefined, {
        getOnInit: true,
      }),
    [columnVisibilityAtomKey],
  );

  // Get values and setters from atoms
  const sorting = useAtomValue(sortingAtom);
  const setSorting = useSetAtom(sortingAtom);

  const columnVisibility: VisibilityState = useAtomValue(columnVisibilityAtom);
  const setColumnVisibility: OnChangeFn<VisibilityState> = useSetAtom(columnVisibilityAtom);

  // Utility functions
  const setPageIndex = useCallback(
    (index: number) => dispatch({ type: "SET_PAGE_INDEX", payload: index } as Action),
    [dispatch],
  );

  const setPageSize = useCallback(
    (size: number) => dispatch({ type: "SET_PAGE_SIZE", payload: size } as Action),
    [dispatch],
  );

  const setQueryFilter = useCallback(
    (filter: string | undefined) =>
      dispatch({ type: "SET_QUERY_FILTER", payload: filter } as Action),
    [dispatch],
  );

  const setSidebarOpen = useCallback(
    (open: boolean) => dispatch({ type: "SET_SIDEBAR_OPEN", payload: open } as Action),
    [dispatch],
  );

  useEffect(() => {
    logger.debug("Table state updated", { state, appName });
  }, [state, appName]);

  return {
    state,
    dispatch,
    sorting,
    setSorting,
    columnVisibility,
    setColumnVisibility,
    setPageIndex,
    setPageSize,
    setQueryFilter,
    setSidebarOpen,
  };
}
