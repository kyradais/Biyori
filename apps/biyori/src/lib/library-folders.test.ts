import { describe, expect, test } from "bun:test";
import { isLibrarySeriesFolder, rebuildScannedAnimeFolders, resolveScannedAnimeFolders, rootSeriesFolders } from "./library-folders";

describe("resolveScannedAnimeFolders", () => {
	const exists = (folders: string[]) => (folder: string) => folders.includes(folder);

	test("rebinds a moved anime to the common nested folder of matched files", () => {
		const updates = resolveScannedAnimeFolders(
			[
				{ animeId: 1, path: "/media/new/Anime/Show/Season 1/01.mkv" },
				{ animeId: 1, path: "/media/new/Anime/Show/Season 2/02.mkv" },
			],
			[{ id: 1, folder: "/media/old/Anime/Show" }],
			["/media/new/Anime"],
			exists([]),
		);

		expect(updates).toEqual([{ animeId: 1, folder: "/media/new/Anime/Show" }]);
	});

	test("keeps a valid assigned folder when the scan hits files inside it", () => {
		const updates = resolveScannedAnimeFolders(
			[{ animeId: 1, path: "/media/Anime/Show/Season 1/01.mkv" }],
			[{ id: 1, folder: "/media/Anime/Show" }],
			["/media/Anime"],
			exists(["/media/Anime/Show"]),
		);

		expect(updates).toEqual([]);
	});

	test("rebinds an existing folder when the scan finds the anime elsewhere in its library root", () => {
		const updates = resolveScannedAnimeFolders(
			[{ animeId: 1, path: "/media/Anime/Show 2/01.mkv" }],
			[{ id: 1, folder: "/media/Anime/Show 1" }],
			["/media/Anime"],
			exists(["/media/Anime/Show 1"]),
		);

		expect(updates).toEqual([{ animeId: 1, folder: "/media/Anime/Show 2" }]);
	});

	test("does not assign a configured root when matched files are directly in separate children", () => {
		const updates = resolveScannedAnimeFolders(
			[
				{ animeId: 1, path: "/media/Anime/Show A/01.mkv" },
				{ animeId: 1, path: "/media/Anime/Show B/02.mkv" },
			],
			[{ id: 1, folder: "" }],
			["/media/Anime"],
			exists([]),
		);

		expect(updates).toEqual([{ animeId: 1, folder: "/media/Anime/Show A" }]);
	});
});

describe("rebuildScannedAnimeFolders", () => {
	test("replaces existing assignments from scan hits and clears unmatched folders", () => {
		const assignments = rebuildScannedAnimeFolders(
			[
				{ animeId: 1, path: "/media/new/Show A/01.mkv" },
				{ animeId: 3, path: "/media/new/Show C/01.mkv" },
			],
			[
				{ id: 1, folder: "/media/old/Show A" },
				{ id: 2, folder: "/media/old/Show B" },
				{ id: 3, folder: "" },
			],
			["/media/new"],
			() => true,
		);

		expect(assignments).toEqual([
			{ animeId: 1, folder: "/media/new/Show A" },
			{ animeId: 2, folder: "" },
			{ animeId: 3, folder: "/media/new/Show C" },
		]);
	});
});

describe("rootSeriesFolders", () => {
	test("surfaces known nested anime folders without duplicate parent rows", () => {
		expect(rootSeriesFolders("/media/Anime", ["/media/Anime/Group", "/media/Anime/Loose"], [{ id: 1, folder: "/media/Anime/Group/Show" }], [])).toEqual([
			"/media/Anime/Loose",
			"/media/Anime/Group/Show",
		]);
	});

	test("retains a directly assigned parent and ignored folder", () => {
		expect(
			rootSeriesFolders(
				"/media/Anime",
				["/media/Anime/Group", "/media/Anime/Ignored"],
				[
					{ id: 1, folder: "/media/Anime/Group" },
					{ id: 2, folder: "/media/Anime/Group/Show" },
				],
				["/media/Anime/Ignored"],
			),
		).toEqual(["/media/Anime/Group", "/media/Anime/Ignored", "/media/Anime/Group/Show"]);
	});

	test("surfaces and validates nested ignored series folders", () => {
		const path = "/media/Anime/Group/Ignored";
		expect(rootSeriesFolders("/media/Anime", ["/media/Anime/Group"], [], [path])).toEqual([path]);
		expect(isLibrarySeriesFolder(path, ["/media/Anime"])).toBe(true);
		expect(isLibrarySeriesFolder("/media/Anime", ["/media/Anime"])).toBe(false);
		expect(isLibrarySeriesFolder("/media/Anime-other/Show", ["/media/Anime"])).toBe(false);
	});
});
