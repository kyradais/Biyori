import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { emptyStoredTitles } from "../../lib/anime-titles";
import { hana } from "./hana-client";
import { type Candidate, toHanaCandidates, withManualTitleAliases } from "./match";

const tempFolders: string[] = [];

afterEach(() => {
	for (const folder of tempFolders.splice(0)) {
		rmSync(folder, { recursive: true, force: true });
	}
});

function candidate(id: number, title: string): Candidate {
	return {
		id,
		title,
		titles: { ...emptyStoredTitles, romaji: title },
		userSynonyms: "",
		type: "TV",
		coverUrl: "",
		bannerUrl: "",
		episodes: 12,
		episodesWatched: 0,
		status: "",
		rewatching: false,
		folder: `/library/${title}`,
		fansub: "",
		lastAiredEpisode: 0,
		airingStatus: "",
		season: "",
		averageScore: 0,
		synopsis: "",
		genres: [],
		producers: [],
		score: null,
		notes: "",
		timesRewatched: 0,
		dateStarted: null,
		dateCompleted: null,
		names: [title.toLowerCase()],
	};
}

describe("withManualTitleAliases", () => {
	test("adds a normalized alias only to its anime candidate without mutating cached candidates", () => {
		const target = candidate(1, "Catalog Name");
		const other = candidate(2, "Other Anime");

		const result = withManualTitleAliases([target, other], [{ animeId: 1, title: "Unknown Release Title" }]);

		expect(result[0]?.names).toEqual(["catalog name", "unknown release title"]);
		expect(result[1]).toBe(other);
		expect(target.names).toEqual(["catalog name"]);
	});

	test("deduplicates aliases and ignores blank titles", () => {
		const target = candidate(1, "Catalog Name");

		const result = withManualTitleAliases(
			[target],
			[
				{ animeId: 1, title: "Catalog Name" },
				{ animeId: 1, title: "Catalog Name" },
				{ animeId: 1, title: "  " },
			],
		);

		expect(result[0]?.names).toEqual(["catalog name"]);
	});

	test("uses a manually parsed title reference to match sibling episodes", async () => {
		const root = mkdtempSync(join(tmpdir(), "biyori-manual-alias-"));
		tempFolders.push(root);
		const folder = join(root, "assigned-anime");
		mkdirSync(folder);
		const referencePath = join(folder, "[Group] Uncatalogued Series - 01 [1080p].mkv");
		writeFileSync(referencePath, "video");
		writeFileSync(join(folder, "[Group] Uncatalogued Series - 02 [1080p].mkv"), "video");

		const reference = await hana.parse({ input: referencePath, path: true });
		expect(reference).not.toBeNull();
		if (!reference) {
			return;
		}

		const aliases = withManualTitleAliases(
			[candidate(7, "Catalog Name")],
			[
				{ animeId: 7, title: reference.rawTitle },
				{ animeId: 7, title: reference.title },
			],
		);
		const result = await hana.scan({
			roots: [folder],
			threshold: 0,
			candidates: toHanaCandidates(aliases),
		});

		expect(result.hits.every((hit) => hit.animeId === 7)).toBe(true);
		expect(result.hits.map((hit) => hit.episode).sort((left, right) => left - right)).toEqual([1, 2]);
	});
});
