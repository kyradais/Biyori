import { log } from "@biyori/logger";
import { t, useTranslation } from "@biyori/translations/react";
import { getRouteApi } from "@tanstack/react-router";
import { type ColumnDef, flexRender, getCoreRowModel, getFilteredRowModel, getSortedRowModel, type SortingState, useReactTable } from "@tanstack/react-table";
import type { inferRouterOutputs } from "@trpc/server";
import { ArrowUpDownIcon, ChevronDownIcon, CircleAlertIcon, FilterIcon, HardDriveIcon, LayoutGridIcon, ListIcon, PlayIcon, Rows3Icon } from "lucide-react";
import { type FormEvent, startTransition, useEffect, useMemo, useRef, useState } from "react";
import { AiringStatusMark } from "@/components/app/anime/airing-status";
import { desktopRpc } from "@/desktop-rpc";
import { formatScore } from "@/lib/anilist-score";
import type { AnimeListViewAs } from "@/lib/schemas/app-settings";
import { seasonSortKey } from "@/lib/season-order";
import { listStatusLabel } from "@/mainview/components/app/anime/list-action";
import { AnimeListProgress } from "@/mainview/components/app/anime/list-progress";
import { AnimeItemCommands } from "@/mainview/components/app/anime-info/item-commands";
import { ListClauseChips, useListClauses } from "@/mainview/components/app/anime-list/clause-filter";
import { ListFilterMenu } from "@/mainview/components/app/anime-list/filter-bar";
import { AnimeListPosterTile, TILE_ROW_HEIGHT, TILE_WIDTH } from "@/mainview/components/app/anime-list/poster-tile";
import { CategoryNav } from "@/mainview/components/app/shared/category-nav";
import { DataTable, resizableTableOptions } from "@/mainview/components/app/shared/data-table";
import { PlaceholderView } from "@/mainview/components/app/shared/placeholder-view";
import { PosterWall } from "@/mainview/components/app/shared/poster-wall";
import { Button } from "@/mainview/components/ui/button";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuSeparator,
	ContextMenuShortcut,
	ContextMenuSub,
	ContextMenuSubContent,
	ContextMenuSubTrigger,
	ContextMenuTrigger,
} from "@/mainview/components/ui/context-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/mainview/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/mainview/components/ui/dropdown-menu";
import { Field, FieldError, FieldLabel } from "@/mainview/components/ui/field";
import { Input } from "@/mainview/components/ui/input";
import { ScrollArea } from "@/mainview/components/ui/scroll-area";
import { TableRow } from "@/mainview/components/ui/table";
import { TableRowsSkeleton } from "@/mainview/components/ui/table-rows-skeleton";
import { ToggleRadio, ToggleRadioItem } from "@/mainview/components/ui/toggle-radio";
import { useAnilistScoreFormat } from "@/mainview/lib/anilist-score-format";
import { animeMatchesListFilter, animeTypeLabel } from "@/mainview/lib/anime-list-filter";
import { formatLocalDateTime, formatTimeAgo } from "@/mainview/lib/format-date";
import { invalidateAnimeQueries } from "@/mainview/lib/invalidate-anime";
import { pickFilePath } from "@/mainview/lib/library-folder";
import { useListFilterText } from "@/mainview/lib/list-filter";
import { adjustEpisodeProgress, libraryEpisodeTooltip, listProgressRatio } from "@/mainview/lib/list-progress";
import { requestAnimeDelete, type SelectedAnime, setOrderedAnimeIds, setSelectedAnime, useSelectedAnime } from "@/mainview/lib/selected-anime";
import { usePersistedTableState } from "@/mainview/lib/table-column-sizing";
import { cn } from "@/mainview/lib/utils";
import { trpc } from "@/mainview/trpc";
import type { AppRouter } from "@/shared/app-router";
import { ANIME_LIST_SEARCH_TAB, type AnimeListTab, type ListStatus, listStatusSchema } from "@/shared/list";

const tabs = listStatusSchema.options;
const SCORE_OPTIONS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;
const route = getRouteApi("/app/anime-list");

const FACETS = ["all", "airing", "next", "behind"] as const;
type Facet = (typeof FACETS)[number];
type ListGlobalFilter = { text: string; facet: Facet; availableOnDisk: boolean };

const SORT_OPTIONS = [
	{ id: "lastUpdated", desc: true, label: () => t("list.lastUpdated") },
	{ id: "title", desc: false, label: () => t("list.animeTitle") },
	{ id: "progress", desc: true, label: () => t("list.progress") },
	{ id: "score", desc: true, label: () => t("list.score") },
	{ id: "airingDate", desc: false, label: () => t("list.airingDate") },
	{ id: "season", desc: true, label: () => t("list.season") },
] as const;
const SORT_KEY = "anime-list-sort";
const DEFAULT_SORT: SortingState = [{ id: "lastUpdated", desc: true }];

function readStoredSort(): SortingState {
	try {
		const stored = JSON.parse(sessionStorage.getItem(SORT_KEY) ?? "null");
		if (stored?.[0]?.id === "season" && stored[0].desc === false) {
			return [{ id: "season", desc: true }];
		}
		const known = SORT_OPTIONS.some((option) => option.id === stored?.[0]?.id && option.desc === stored[0].desc);
		return known ? stored : DEFAULT_SORT;
	} catch {
		return DEFAULT_SORT;
	}
}

type AnimeRow = inferRouterOutputs<AppRouter>["anime"]["list"][number];
export type AnimeInfoTab = "main" | "list";
const EMPTY_ROWS: AnimeRow[] = [];

function toSelected(row: AnimeRow, status: ListStatus): SelectedAnime {
	return {
		id: row.id,
		title: row.title,
		folder: row.folder,
		episodes: row.episodes,
		episodesWatched: row.episodesWatched,
		status,
		notes: row.notes ?? "",
	};
}

export function listStatusFallback(tab: AnimeListTab): ListStatus {
	return tab === ANIME_LIST_SEARCH_TAB ? "Currently watching" : tab;
}

function rowListStatus(row: AnimeRow, fallback: ListStatus): ListStatus {
	const parsed = listStatusSchema.safeParse(row.status);
	return parsed.success ? parsed.data : fallback;
}

function hasNextEpisode(row: AnimeRow): boolean {
	return !!row.libraryEpisodes?.includes(row.episodesWatched + 1);
}

function matchesFacet(row: AnimeRow, facet: Facet): boolean {
	switch (facet) {
		case "airing":
			return row.airingStatus === "Currently airing";
		case "next":
			return hasNextEpisode(row);
		case "behind":
			return (row.lastAiredEpisode ?? 0) > row.episodesWatched;
		default:
			return true;
	}
}

function isAiringFinished(status: string | null | undefined): boolean {
	return status === "Finished airing" || status === "Finished" || status === "Cancelled";
}

function ListUserScoreCell({ score, onScoreChange, saving }: { score: number | null | undefined; onScoreChange: (score: number) => void; saving: boolean }) {
	const { t } = useTranslation();
	const format = useAnilistScoreFormat();
	const text = formatScore(score, format);
	const [scoreMenuOpen, setScoreMenuOpen] = useState(false);
	return (
		<div className='group/score flex w-full items-center gap-1'>
			<span className={cn("min-w-0 flex-1 text-right tabular-nums", score ? undefined : "text-muted-foreground")}>{text}</span>
			<DropdownMenu open={scoreMenuOpen} onOpenChange={setScoreMenuOpen}>
				<DropdownMenuTrigger
					render={
						<Button
							type='button'
							variant='ghost'
							size='icon-xs'
							aria-label={t("anime.score")}
							disabled={saving}
							className='pointer-events-none opacity-0 transition-opacity group-hover/score:pointer-events-auto group-hover/score:opacity-100 group-focus-within/score:pointer-events-auto group-focus-within/score:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100 disabled:!opacity-0 group-hover/score:disabled:!opacity-50 group-focus-within/score:disabled:!opacity-50'
							onClick={(event) => event.stopPropagation()}
						/>
					}>
					<ChevronDownIcon className='size-3' />
				</DropdownMenuTrigger>
				<DropdownMenuContent
					align='end'
					onClick={(event) => {
						event.stopPropagation();
						setScoreMenuOpen(false);
					}}>
					<DropdownMenuRadioGroup
						value={String(score ?? 0)}
						onValueChange={(value) => {
							const nextScore = SCORE_OPTIONS.find((option) => String(option) === value);
							if (nextScore !== undefined) {
								onScoreChange(nextScore);
							}
						}}>
						{SCORE_OPTIONS.map((option) => (
							<DropdownMenuRadioItem key={option} value={String(option)}>
								{option}
							</DropdownMenuRadioItem>
						))}
					</DropdownMenuRadioGroup>
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	);
}

function PlayingOrAiringCell({ playing, status }: { playing: boolean; status: string | null | undefined }) {
	const { t } = useTranslation();
	if (playing) {
		return (
			<span className='flex justify-center' title={t("list.nowPlaying")}>
				<PlayIcon className='size-3.5 fill-current text-success' aria-label={t("list.nowPlaying")} />
			</span>
		);
	}
	return (
		<span className='flex justify-center'>
			<AiringStatusMark status={status} shape='square' />
		</span>
	);
}

const columns: ColumnDef<AnimeRow>[] = [
	{
		id: "airingStatus",
		accessorKey: "airingStatus",
		header: () => <span className='sr-only'>{t("list.airingStatus")}</span>,
		enableSorting: true,
		enableResizing: false,
		size: 32,
		minSize: 32,
		maxSize: 32,
		meta: { className: "px-2" },
		cell: ({ row, table }) => <PlayingOrAiringCell playing={table.options.meta?.playingId === row.original.id} status={row.original.airingStatus} />,
	},
	{
		accessorKey: "title",
		header: () => t("list.animeTitle"),
		size: 280,
		minSize: 120,
		meta: { className: "min-w-0" },
		cell: ({ row }) => {
			const nextAvailable = hasNextEpisode(row.original);
			return (
				<span
					title={row.original.title}
					className={cn(
						"block min-w-0 truncate font-medium text-sm",
						nextAvailable ? "text-primary" : "text-foreground",
						"[tr[data-playing]_&]:font-semibold [tr[data-playing]_&]:text-inherit",
					)}>
					{row.original.title}
				</span>
			);
		},
	},
	{
		id: "progress",
		accessorFn: (row) => listProgressRatio(row.episodesWatched, row.episodes),
		header: () => t("list.progress"),
		size: 180,
		minSize: 120,
		cell: ({ row, table }) => {
			const finished = isAiringFinished(row.original.airingStatus);
			const nextAiring = row.original.nextAiringAt ? formatLocalDateTime(row.original.nextAiringAt) : undefined;
			return (
				<span
					className='block min-w-0'
					title={libraryEpisodeTooltip({
						watched: row.original.episodesWatched,
						total: row.original.episodes,
						aired: row.original.lastAiredEpisode,
						finished,
						libraryEpisodes: row.original.libraryEpisodes,
						nextAiring: nextAiring && nextAiring !== "-" ? nextAiring : undefined,
					})}>
					<AnimeListProgress
						watched={row.original.episodesWatched}
						total={row.original.episodes}
						available={row.original.availableEpisode}
						aired={row.original.lastAiredEpisode}
						finished={finished}
						status={(row.original.status as ListStatus) ?? "Currently watching"}
						onEpisodeChange={(delta) => table.options.meta?.onEpisodeChange?.(row.original, delta)}
						saving={table.options.meta?.savingEpisodes ?? false}
					/>
				</span>
			);
		},
	},
	{
		id: "airingDate",
		accessorFn: (row) => row.nextAiringAt ?? (isAiringFinished(row.airingStatus) ? row.endDate : null) ?? undefined,
		sortUndefined: "last",
		header: () => t("list.airingDate"),
		size: 140,
		minSize: 96,
		cell: ({ row }) => {
			const next = row.original.nextAiringAt;
			if (next) {
				const absolute = formatLocalDateTime(next);
				return (
					<span className='tabular-nums text-muted-foreground' title={absolute === "-" ? undefined : absolute}>
						{formatTimeAgo(next)}
					</span>
				);
			}
			const last = isAiringFinished(row.original.airingStatus) ? row.original.endDate : null;
			if (last) {
				return <span className='tabular-nums text-muted-foreground'>{last}</span>;
			}
			return <span className='text-muted-foreground'>-</span>;
		},
	},
	{
		accessorKey: "score",
		header: () => t("list.score"),
		cell: ({ row, table }) => (
			<ListUserScoreCell
				score={row.original.score}
				onScoreChange={(score) => table.options.meta?.onScoreChange?.(row.original, score)}
				saving={table.options.meta?.savingEpisodes ?? false}
			/>
		),
	},
	{
		accessorKey: "averageScore",
		header: () => t("list.average"),
		cell: ({ row }) => <span className={cn("text-right tabular-nums", row.original.averageScore ? undefined : "text-muted-foreground")}>{row.original.averageScore}%</span>,
	},
	{
		accessorKey: "type",
		header: () => t("list.type"),
		cell: ({ row }) => <span className={row.original.type ? undefined : "text-muted-foreground"}>{row.original.type ? animeTypeLabel(row.original.type) : "-"}</span>,
	},
	{
		id: "season",
		accessorFn: (row) => seasonSortKey(row.season),
		sortUndefined: "last",
		header: () => t("list.season"),
		cell: ({ row }) => <span className={row.original.season ? undefined : "text-muted-foreground"}>{row.original.season || "-"}</span>,
	},
	{
		accessorKey: "started",
		header: () => t("list.started"),
		cell: ({ row }) => <span className={row.original.started ? undefined : "text-muted-foreground"}>{row.original.started ?? "-"}</span>,
	},
	{
		accessorKey: "completed",
		header: () => t("list.completedDate"),
		cell: ({ row }) => <span className={row.original.completed ? undefined : "text-muted-foreground"}>{row.original.completed ?? "-"}</span>,
	},
	{
		accessorKey: "lastUpdated",
		header: () => t("list.lastUpdated"),
		cell: ({ row }) => {
			const absolute = formatLocalDateTime(row.original.lastUpdated);
			return (
				<span className='text-muted-foreground' title={absolute === "-" ? undefined : absolute}>
					{formatTimeAgo(row.original.lastUpdated)}
				</span>
			);
		},
	},
];

const commandParts = {
	Item: ContextMenuItem,
	Sub: ContextMenuSub,
	SubTrigger: ContextMenuSubTrigger,
	SubContent: ContextMenuSubContent,
	Separator: ContextMenuSeparator,
	Shortcut: ContextMenuShortcut,
};

function AnimeListViewToggle({ value, onValueChange }: { value: AnimeListViewAs; onValueChange: (value: AnimeListViewAs) => void }) {
	const { t } = useTranslation();
	return (
		<ToggleRadio
			aria-label={t("list.view")}
			value={value}
			onValueChange={(next) => {
				if (next === "compact" || next === "posters") {
					onValueChange(next);
				}
			}}>
			<ToggleRadioItem value='posters' aria-label={t("list.posters")}>
				<LayoutGridIcon />
			</ToggleRadioItem>
			<ToggleRadioItem value='compact' aria-label={t("list.compact")}>
				<Rows3Icon />
			</ToggleRadioItem>
		</ToggleRadio>
	);
}

function ManualEpisodeMatchDialog({ anime, onClose }: { anime: SelectedAnime; onClose: () => void }) {
	const { t } = useTranslation();
	const [episode, setEpisode] = useState("1");
	const [filePath, setFilePath] = useState("");
	const [pickerError, setPickerError] = useState<string | null>(null);
	const match = trpc.library.matchEpisode.useMutation({ onSuccess: onClose });
	const episodeNumber = Number(episode);
	const validEpisode = Number.isSafeInteger(episodeNumber) && episodeNumber > 0;

	async function selectFile(): Promise<void> {
		setPickerError(null);
		match.reset();
		try {
			const path = await pickFilePath(anime.folder);
			if (path) {
				setFilePath(path);
			}
		} catch (error) {
			setPickerError(error instanceof Error ? error.message : t("anime.manualMatch.pickFailed"));
		}
	}

	function submit(event: FormEvent<HTMLFormElement>): void {
		event.preventDefault();
		if (!validEpisode || !filePath) {
			return;
		}
		match.mutate({ animeId: anime.id, episode: episodeNumber, path: filePath });
	}

	return (
		<Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
			<DialogContent className='sm:max-w-md'>
				<DialogHeader>
					<DialogTitle>{t("anime.manualMatch.title")}</DialogTitle>
					<DialogDescription>{t("anime.manualMatch.description", { title: anime.title })}</DialogDescription>
				</DialogHeader>
				<form className='flex flex-col gap-4' onSubmit={submit}>
					<div className='flex items-end gap-2'>
						<Field className='min-w-0 flex-1'>
							<FieldLabel htmlFor='manual-episode-number'>{t("anime.manualMatch.episodeNumber")}</FieldLabel>
							<Input
								id='manual-episode-number'
								type='number'
								min={1}
								step={1}
								required
								value={episode}
								onChange={(event) => {
									setEpisode(event.currentTarget.value);
									match.reset();
								}}
							/>
						</Field>
						<Button type='button' variant='outline' onClick={() => void selectFile()}>
							{t("anime.manualMatch.selectFile")}
						</Button>
					</div>
					<Field>
						<FieldLabel htmlFor='manual-episode-file'>{t("anime.manualMatch.selectedFile")}</FieldLabel>
						<Input id='manual-episode-file' value={filePath} readOnly placeholder={t("anime.manualMatch.noFileSelected")} title={filePath || undefined} />
					</Field>
					<FieldError>{pickerError ?? match.error?.message}</FieldError>
					<DialogFooter>
						<Button type='button' variant='outline' onClick={onClose}>
							{t("common.cancel")}
						</Button>
						<Button type='submit' disabled={!filePath || !validEpisode} loading={match.isPending}>
							{t("anime.manualMatch.confirm")}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

export function AnimeListView({
	tab,
	openAnimeId,
	onTabChange,
	onOpenAnime,
}: {
	tab: AnimeListTab;
	openAnimeId: number | undefined;
	onTabChange: (tab: AnimeListTab) => void;
	onOpenAnime: (id: number, infoTab?: AnimeInfoTab) => void;
}) {
	const listFilter = useListFilterText();
	const { t } = useTranslation();
	const facet: Facet = route.useSearch({ select: (search) => search.facet }) ?? "all";
	const settingsQuery = trpc.settings.get.useQuery();
	const availableOnDisk = settingsQuery.data?.animeListOnDiskOnly ?? false;
	const navigate = route.useNavigate();
	const clauseProps = useListClauses();
	// must be referentially stable: a new object each render re-runs filtering, whose auto page reset re-renders again (freeze)
	const globalFilter = useMemo<ListGlobalFilter | undefined>(
		() => (listFilter.trim() || facet !== "all" || availableOnDisk ? { text: listFilter, facet, availableOnDisk } : undefined),
		[listFilter, facet, availableOnDisk],
	);
	const searching = listFilter.trim().length > 0;
	const onSearchTab = tab === ANIME_LIST_SEARCH_TAB;
	const groupedSearch = searching && onSearchTab;
	const statusFallback = listStatusFallback(tab);
	const lastListTab = useRef<ListStatus>(statusFallback);
	const wasSearching = useRef(searching);
	if (tab !== ANIME_LIST_SEARCH_TAB) {
		lastListTab.current = tab;
	}
	const listStatus = onSearchTab ? lastListTab.current : statusFallback;
	const utils = trpc.useUtils();
	const listQuery = trpc.anime.list.useQuery(groupedSearch ? {} : { status: listStatus }, {
		placeholderData: (previousData) => {
			if (!previousData) {
				return previousData;
			}
			if (groupedSearch) {
				return previousData;
			}
			return previousData.filter((row) => row.status === listStatus);
		},
	});
	const playingId =
		trpc.media.nowPlaying.useQuery(undefined, {
			select: (snapshot) => snapshot?.match?.id ?? null,
		}).data ?? null;
	const saveEntry = trpc.anilist.saveEntry.useMutation({
		onMutate: (variables) => {
			const progress = variables.progress;
			if (typeof progress !== "number") {
				return undefined;
			}
			const input = groupedSearch ? {} : { status: listStatus };
			const previous = utils.anime.list.getData(input)?.find((row) => row.id === variables.animeId);
			const score = variables.score;
			const scoreUpdate = score === null || typeof score === "number" ? { score: typeof score === "number" && score > 0 ? score : null } : {};
			utils.anime.list.setData(input, (rows) => rows?.map((row) => (row.id === variables.animeId ? { ...row, episodesWatched: progress, ...scoreUpdate } : row)));
			return { input, previousProgress: previous?.episodesWatched, previousScore: previous?.score };
		},
		onSuccess: (_data, variables) => {
			void invalidateAnimeQueries(utils, "entrySaved", variables.animeId);
		},
		onError: (error, variables, context) => {
			if (context?.previousProgress !== undefined) {
				const { input, previousProgress, previousScore } = context;
				utils.anime.list.setData(input, (rows) =>
					rows?.map((row) =>
						row.id === variables.animeId ? { ...row, episodesWatched: previousProgress, ...(previousScore !== undefined ? { score: previousScore } : {}) } : row,
					),
				);
			}
			log.error("Could not save anime list entry", error);
		},
	});
	const scan = trpc.library.scan.useMutation();
	const playNext = trpc.library.playNext.useMutation();
	const playRandom = trpc.library.playRandom.useMutation();
	const selected = useSelectedAnime();
	const [sorting, setSorting] = useState<SortingState>(readStoredSort);
	const [menuRow, setMenuRow] = useState<AnimeRow | null>(null);
	const [manualMatchAnime, setManualMatchAnime] = useState<SelectedAnime | null>(null);
	const { columnSizing, onColumnSizingChange, columnOrder, onColumnOrderChange, columnVisibility, onColumnVisibilityChange } = usePersistedTableState("anime-list");
	const viewAs: AnimeListViewAs = settingsQuery.data?.animeListViewAs ?? "compact";
	const posters = viewAs === "posters";
	const setSettings = trpc.settings.set.useMutation({
		onSuccess: (settings) => {
			utils.settings.get.setData(undefined, settings);
		},
	});
	const table = useReactTable({
		data: listQuery.data ?? EMPTY_ROWS,
		columns,
		...resizableTableOptions,
		getCoreRowModel: getCoreRowModel(),
		getFilteredRowModel: getFilteredRowModel(),
		getSortedRowModel: getSortedRowModel(),
		getRowId: (row) => String(row.id),
		globalFilterFn: (row, _columnId, filterValue: ListGlobalFilter) =>
			matchesFacet(row.original, filterValue.facet) && animeMatchesListFilter(row.original, filterValue.text, filterValue.availableOnDisk),
		onSortingChange: (updater) => {
			const next = typeof updater === "function" ? updater(sorting) : updater;
			sessionStorage.setItem(SORT_KEY, JSON.stringify(next));
			setSorting(next);
		},
		onColumnSizingChange,
		onColumnOrderChange,
		onColumnVisibilityChange,
		state: { sorting, globalFilter, columnSizing, columnOrder, columnVisibility },
		meta: {
			playingId,
			onEpisodeChange: changeWatchedEpisodes,
			onScoreChange: changeAnimeScore,
			savingEpisodes: saveEntry.isPending,
		},
	});
	const tableRef = useRef(table);
	tableRef.current = table;
	const selectedRef = useRef(selected);
	selectedRef.current = selected;

	const filteredRows = table.getFilteredRowModel().rows;
	const sortedRows = table.getRowModel().rows;
	const visualIdsKey = useMemo(() => {
		if (!groupedSearch) {
			return sortedRows.map((row) => row.original.id).join("\0");
		}
		const byStatus = new Map<string, number[]>();
		for (const row of sortedRows) {
			const key = row.original.status ?? "";
			const ids = byStatus.get(key) ?? [];
			ids.push(row.original.id);
			byStatus.set(key, ids);
		}
		return tabs.flatMap((status) => byStatus.get(status) ?? []).join("\0");
	}, [sortedRows, groupedSearch]);

	function selectRow(row: AnimeRow) {
		setSelectedAnime(toSelected(row, rowListStatus(row, statusFallback)));
	}
	// memoized rows keep their first handlers; route them through a ref so they never go stale
	const handlers = {
		selectRow,
		onOpenAnime,
		setMenuRow,
		prefetch: (id: number) => {
			void utils.anime.byId.prefetch({ id }, { staleTime: 30_000 });
		},
		playNext: playNext.mutate,
	};
	const rowHandlers = useRef(handlers);
	rowHandlers.current = handlers;

	const tileHandlers = useMemo(
		() => ({
			open: (row: AnimeRow) => {
				rowHandlers.current.selectRow(row);
				rowHandlers.current.onOpenAnime(row.id, "main");
			},
			menu: (row: AnimeRow) => {
				rowHandlers.current.selectRow(row);
				rowHandlers.current.setMenuRow(row);
			},
			hover: (row: AnimeRow) => {
				rowHandlers.current.prefetch(row.id);
			},
			play: (row: AnimeRow) => {
				rowHandlers.current.playNext({ animeId: row.id, episodesWatched: row.episodesWatched });
			},
		}),
		[],
	);

	useEffect(() => {
		const started = searching && !wasSearching.current;
		wasSearching.current = searching;
		if (started) {
			onTabChange(ANIME_LIST_SEARCH_TAB);
			return;
		}
		if (!searching && tab === ANIME_LIST_SEARCH_TAB) {
			onTabChange(lastListTab.current);
		}
	}, [searching, tab, onTabChange]);

	useEffect(() => {
		setOrderedAnimeIds(visualIdsKey === "" ? [] : visualIdsKey.split("\0").map(Number));
	}, [visualIdsKey]);

	useEffect(() => {
		if (!openAnimeId || !listQuery.data) {
			return;
		}
		const openRow = listQuery.data.find((row) => row.id === openAnimeId);
		if (openRow && selected?.id !== openAnimeId) {
			setSelectedAnime(toSelected(openRow, rowListStatus(openRow, statusFallback)));
		}
	}, [openAnimeId, listQuery.data, selected?.id, statusFallback]);

	useEffect(() => {
		return () => {
			setSelectedAnime(null);
			setOrderedAnimeIds([]);
		};
	}, []);

	useEffect(() => {
		function isTypingTarget(target: EventTarget | null): boolean {
			if (!(target instanceof HTMLElement)) {
				return false;
			}
			return Boolean(
				target.closest(
					"input, textarea, select, [contenteditable=true], [data-slot=select-content], [data-slot=dropdown-menu-content], [data-slot=context-menu-content], [data-slot=alert-dialog-content]",
				),
			);
		}

		function onKeyDown(event: KeyboardEvent) {
			if (isTypingTarget(event.target)) {
				return;
			}
			const current = selectedRef.current;
			const row = tableRef.current
				.getRowModel()
				.rows.map((item) => item.original)
				.find((item) => item.id === current?.id);
			if (!row) {
				return;
			}
			if (event.key === "Delete") {
				event.preventDefault();
				requestAnimeDelete(toSelected(row, rowListStatus(row, statusFallback)));
			}
			if (event.ctrlKey && event.key.toLowerCase() === "o" && row.folder) {
				event.preventDefault();
				void desktopRpc.request.openPath({ path: row.folder });
			}
			if (event.key === "F5") {
				event.preventDefault();
				void scan.mutateAsync();
			}
			if (event.ctrlKey && event.key.toLowerCase() === "n") {
				event.preventDefault();
				void playNext.mutateAsync({
					animeId: row.id,
					episodesWatched: row.episodesWatched,
				});
			}
			if (event.ctrlKey && event.key.toLowerCase() === "r") {
				event.preventDefault();
				void playRandom.mutateAsync({ animeId: row.id });
			}
		}
		window.addEventListener("keydown", onKeyDown);
		return () => {
			window.removeEventListener("keydown", onKeyDown);
		};
	}, [statusFallback, scan, playNext, playRandom]);

	const menuAnime = menuRow ? toSelected(menuRow, rowListStatus(menuRow, statusFallback)) : null;
	const skeletonHeaders = table.getFlatHeaders().map((header) => flexRender(header.column.columnDef.header, header.getContext()));

	const statusRows = listQuery.data ?? EMPTY_ROWS;
	const facetTabs = useMemo(() => FACETS.map((id) => ({ id, label: `${t(`list.facet.${id}`)} ${statusRows.filter((row) => matchesFacet(row, id)).length}` })), [statusRows, t]);
	const sortOption = SORT_OPTIONS.find((option) => option.id === sorting[0]?.id && option.desc === sorting[0]?.desc);

	function setFacet(next: Facet): void {
		void navigate({ search: (prev) => ({ ...prev, facet: next === "all" ? undefined : next }), replace: true });
	}

	function scanAnime(anime: SelectedAnime): void {
		if (!anime.folder) {
			void scan.mutateAsync();
			return;
		}
		void scan.mutateAsync({ animeId: anime.id });
	}

	function changeWatchedEpisodes(row: AnimeRow, delta: -1 | 1): void {
		const progress = adjustEpisodeProgress(row.episodesWatched, delta, row.episodes);
		if (progress === row.episodesWatched) {
			return;
		}
		saveEntry.mutate({
			animeId: row.id,
			status: rowListStatus(row, statusFallback),
			progress,
			notes: row.notes ?? "",
			rewatching: row.rewatching,
		});
	}

	function changeAnimeScore(row: AnimeRow, score: number): void {
		saveEntry.mutate({
			animeId: row.id,
			status: rowListStatus(row, statusFallback),
			progress: row.episodesWatched,
			notes: row.notes ?? "",
			rewatching: row.rewatching,
			score: score === 0 ? null : score,
		});
	}

	function matchEpisodes(anime: SelectedAnime): void {
		if (anime.folder) {
			setManualMatchAnime(anime);
		}
	}

	function setViewAs(next: AnimeListViewAs): void {
		startTransition(() => {
			const current = utils.settings.get.getData();
			if (current) {
				utils.settings.get.setData(undefined, { ...current, animeListViewAs: next });
			}
		});
		void setSettings.mutateAsync({ animeListViewAs: next });
	}

	function setOnDiskFilter(next: boolean): void {
		startTransition(() => {
			const current = utils.settings.get.getData();
			if (current) {
				utils.settings.get.setData(undefined, { ...current, animeListOnDiskOnly: next });
			}
		});
		void setSettings.mutateAsync({ animeListOnDiskOnly: next });
	}

	return (
		<div className='flex h-full min-h-0 flex-col'>
			<div className='flex shrink-0 items-center gap-2 border-b bg-card px-3 py-1.5'>
				<div className='rounded-lg border border-border/60 p-0.5'>
					<CategoryNav
						items={facetTabs}
						value={facet}
						onValueChange={(id) => setFacet(id as Facet)}
						aria-label={t("list.facet.label")}
						layoutId='anime-list-facets'
						arrows={false}
						compact
					/>
				</div>
				<span className='flex-1' />
				<ListFilterMenu {...clauseProps}>
					<Button type='button' variant='ghost' aria-label={t("list.filter")}>
						<FilterIcon data-icon='inline-start' />
						{t("list.filter")}
						{clauseProps.clauses.length > 0 ? <span className='tabular-nums text-muted-foreground'>{clauseProps.clauses.length}</span> : null}
					</Button>
				</ListFilterMenu>
				<DropdownMenu>
					<DropdownMenuTrigger render={<Button type='button' variant='ghost' aria-label={t("list.sort")} />}>
						<ArrowUpDownIcon data-icon='inline-start' />
						{sortOption ? sortOption.label() : t("list.sort")}
					</DropdownMenuTrigger>
					<DropdownMenuContent align='end'>
						<DropdownMenuRadioGroup
							value={sortOption?.id ?? ""}
							onValueChange={(value) => {
								const next = SORT_OPTIONS.find((option) => option.id === value);
								if (next) {
									table.setSorting([{ id: next.id, desc: next.desc }]);
								}
							}}>
							{SORT_OPTIONS.map((option) => (
								<DropdownMenuRadioItem key={option.id} value={option.id}>
									{option.label()}
								</DropdownMenuRadioItem>
							))}
						</DropdownMenuRadioGroup>
					</DropdownMenuContent>
				</DropdownMenu>
				<Button
					type='button'
					variant={availableOnDisk ? "secondary" : "ghost"}
					aria-label={t("list.onDisk")}
					aria-pressed={availableOnDisk}
					onClick={() => setOnDiskFilter(!availableOnDisk)}>
					<HardDriveIcon data-icon='inline-start' />
					{t("list.onDisk")}
				</Button>
				<AnimeListViewToggle value={viewAs} onValueChange={setViewAs} />
			</div>
			<ListClauseChips />
			<div className='min-h-0 flex-1'>
				<ContextMenu>
					<ContextMenuTrigger className='block h-full min-h-0'>
						<ScrollArea className='h-full'>
							{listQuery.isPending && !listQuery.data ? <TableRowsSkeleton columnCount={skeletonHeaders.length} headers={skeletonHeaders} /> : null}
							{listQuery.error ? <PlaceholderView icon={CircleAlertIcon} title={t("list.couldNotLoad")} description={listQuery.error.message} /> : null}
							{listQuery.data && listQuery.data.length === 0 ? <PlaceholderView icon={ListIcon} title={t("list.noAnime")} description={t("list.nothingInList")} /> : null}
							{listQuery.data && listQuery.data.length > 0 && filteredRows.length === 0 ? (
								<PlaceholderView icon={FilterIcon} title={t("list.noMatches")} description={t("list.nothingMatched")} />
							) : null}
							{filteredRows.length > 0 && posters ? (
								<div className='p-3'>
									<PosterWall
										items={sortedRows.map((row) => row.original)}
										getKey={(row) => String(row.id)}
										tileWidth={TILE_WIDTH}
										rowHeight={TILE_ROW_HEIGHT}
										renderTile={(row) => (
											<AnimeListPosterTile
												row={row}
												selected={selected?.id === row.id}
												playing={playingId === row.id}
												onOpen={tileHandlers.open}
												onMenu={tileHandlers.menu}
												onHover={tileHandlers.hover}
												onPlay={tileHandlers.play}
											/>
										)}
									/>
								</div>
							) : null}
							{filteredRows.length > 0 && !posters ? (
								<DataTable
									table={table}
									compact
									rowSize={32}
									rowVersion={(row) => `${row.original.id === selected?.id ? 1 : 0}${row.original.id === playingId ? 1 : 0}`}
									groupBy={groupedSearch ? (row) => rowListStatus(row.original, statusFallback) : undefined}
									groupOrder={tabs}
									groupLabel={(value) => listStatusLabel(String(value))}
									renderRow={(row, cells) => (
										<TableRow
											data-state={selected?.id === row.original.id ? "selected" : undefined}
											data-playing={row.original.id === playingId ? "true" : undefined}
											className={cn(
												"group cursor-pointer data-stripe:bg-muted/25",
												row.original.id === playingId
													? "bg-list-playing text-list-playing-foreground data-stripe:bg-list-playing hover:bg-list-playing data-[state=selected]:bg-list-playing"
													: null,
											)}
											onClick={() => {
												rowHandlers.current.selectRow(row.original);
												rowHandlers.current.onOpenAnime(row.original.id, "main");
											}}
											onPointerEnter={() => {
												void utils.anime.byId.prefetch({ id: row.original.id }, { staleTime: 30_000 }).then(() => {
													log.debug("prefetch", row.original.id);
												});
											}}
											onContextMenu={() => {
												rowHandlers.current.selectRow(row.original);
												setMenuRow(row.original);
											}}>
											{cells}
										</TableRow>
									)}
								/>
							) : null}
						</ScrollArea>
					</ContextMenuTrigger>
					<ContextMenuContent className='min-w-56'>
						{menuAnime ? (
							<AnimeItemCommands
								parts={commandParts}
								anime={menuAnime}
								onInformation={() => {
									onOpenAnime(menuAnime.id, "main");
								}}
								onEdit={() => {
									onOpenAnime(menuAnime.id, "list");
								}}
								onDelete={() => {
									requestAnimeDelete(menuAnime);
								}}
								onScanAvailableEpisodes={scanAnime}
								onMatchEpisodes={matchEpisodes}
							/>
						) : null}
					</ContextMenuContent>
				</ContextMenu>
			</div>
			{manualMatchAnime ? <ManualEpisodeMatchDialog key={manualMatchAnime.id} anime={manualMatchAnime} onClose={() => setManualMatchAnime(null)} /> : null}
		</div>
	);
}
