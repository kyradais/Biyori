import { dirname } from "node:path";
import { pathUnderRoot } from "@biyori/recognition";
import { isPathInsideFolder, sameFolderPath } from "./folder-path";

type AnimeFolderHit = { animeId: number; path: string };
type AnimeFolder = { id: number; folder: string };

export function isLibrarySeriesFolder(folder: string, roots: readonly string[]): boolean {
	return roots.some((root) => pathUnderRoot(folder, root) && !sameFolderPath(folder, root));
}

function firstFolderBelowRoot(folder: string, root: string): string | null {
	let current = folder;
	while (!sameFolderPath(dirname(current), root)) {
		const parent = dirname(current);
		if (sameFolderPath(parent, current)) {
			return null;
		}
		current = parent;
	}
	return sameFolderPath(current, root) ? null : current;
}

function commonFolder(paths: readonly string[], root: string): string | null {
	const folders = paths.map(dirname);
	let current = folders[0];
	if (!current) {
		return null;
	}
	while (!folders.every((folder) => isPathInsideFolder(folder, current))) {
		const parent = dirname(current);
		if (sameFolderPath(parent, current)) {
			return null;
		}
		current = parent;
	}
	if (!sameFolderPath(current, root)) {
		return current;
	}
	const counts = new Map<string, number>();
	for (const folder of folders) {
		const child = firstFolderBelowRoot(folder, root);
		if (child) {
			counts.set(child, (counts.get(child) ?? 0) + 1);
		}
	}
	return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
}

function inferFolder(paths: readonly string[], roots: readonly string[]): string | null {
	const byRoot = new Map<string, string[]>();
	for (const path of paths) {
		const root = roots.filter((candidate) => pathUnderRoot(path, candidate)).sort((a, b) => b.length - a.length)[0];
		if (!root) {
			continue;
		}
		const files = byRoot.get(root) ?? [];
		files.push(path);
		byRoot.set(root, files);
	}
	const selected = [...byRoot].sort((a, b) => b[1].length - a[1].length || b[0].length - a[0].length)[0];
	return selected ? commonFolder(selected[1], selected[0]) : null;
}

export function resolveScannedAnimeFolders(
	hits: readonly AnimeFolderHit[],
	currentFolders: readonly AnimeFolder[],
	roots: readonly string[],
	folderExists: (folder: string) => boolean,
): Array<{ animeId: number; folder: string }> {
	const currentByAnime = new Map(currentFolders.map((row) => [row.id, row.folder]));
	const hitsByAnime = new Map<number, string[]>();
	for (const hit of hits) {
		const paths = hitsByAnime.get(hit.animeId) ?? [];
		paths.push(hit.path);
		hitsByAnime.set(hit.animeId, paths);
	}

	const updates: Array<{ animeId: number; folder: string }> = [];
	for (const [animeId, paths] of hitsByAnime) {
		const current = currentByAnime.get(animeId) ?? "";
		const currentIsValid = current.length > 0 && folderExists(current) && roots.some((root) => pathUnderRoot(current, root)) && paths.some((path) => pathUnderRoot(path, current));
		if (currentIsValid) {
			continue;
		}
		const folder = inferFolder(paths, roots);
		if (folder && !sameFolderPath(current, folder)) {
			updates.push({ animeId, folder });
		}
	}
	return updates;
}

export function rebuildScannedAnimeFolders(
	hits: readonly AnimeFolderHit[],
	currentFolders: readonly AnimeFolder[],
	roots: readonly string[],
	folderExists: (folder: string) => boolean,
): Array<{ animeId: number; folder: string }> {
	const inferred = resolveScannedAnimeFolders(
		hits,
		currentFolders.map(({ id }) => ({ id, folder: "" })),
		roots,
		folderExists,
	);
	const foldersByAnime = new Map<number, string>();
	for (const { animeId, folder } of inferred) {
		foldersByAnime.set(animeId, folder);
	}
	return currentFolders.map(({ id }) => ({ animeId: id, folder: foldersByAnime.get(id) ?? "" }));
}

export function rootSeriesFolders(root: string, directFolders: readonly string[], animeFolders: readonly AnimeFolder[], ignoredFolders: readonly string[]): string[] {
	const knownFolders = animeFolders.map((row) => row.folder).filter((folder) => folder.length > 0 && isLibrarySeriesFolder(folder, [root]));
	const nestedIgnoredFolders = ignoredFolders.filter((folder) => isLibrarySeriesFolder(folder, [root]));
	const nestedFolders = [...knownFolders, ...nestedIgnoredFolders];
	const keptDirectFolders = directFolders.filter((folder) => {
		const hasOwner = knownFolders.some((known) => sameFolderPath(folder, known));
		const isIgnored = ignoredFolders.some((ignored) => sameFolderPath(folder, ignored));
		const hidesNestedSeries = nestedFolders.some((nested) => isLibrarySeriesFolder(nested, [folder]));
		return hasOwner || isIgnored || !hidesNestedSeries;
	});
	const result: string[] = [];
	for (const folder of [...keptDirectFolders, ...nestedFolders]) {
		if (!result.some((entry) => sameFolderPath(entry, folder))) {
			result.push(folder);
		}
	}
	return result;
}
