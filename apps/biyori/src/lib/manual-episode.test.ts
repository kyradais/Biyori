import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "../main/db/schema";
import { episodeFile } from "../main/db/schema";
import { indexManualEpisode } from "./manual-episode";

const fixtures: Array<{ sqlite: InstanceType<typeof Database>; root: string }> = [];

function createFixture() {
	const root = mkdtempSync(join(tmpdir(), "biyori-manual-episode-"));
	const folder = join(root, "Example Anime");
	mkdirSync(folder);

	const sqlite = new Database(":memory:");
	sqlite.exec(`
		create table anime (id integer primary key, folder text not null);
		create table list_entry (anime_id integer primary key, status text not null, episodes_watched integer not null, last_updated text not null);
		create table episode_file (
			id text primary key,
			anime_id integer not null,
			episode integer not null,
			path text not null unique,
			size integer not null,
			manual integer not null default 0,
			created_at text not null
		);
	`);
	sqlite.prepare("insert into anime (id, folder) values (?, ?)").run(42, folder);
	sqlite.prepare("insert into list_entry (anime_id, status, episodes_watched, last_updated) values (?, ?, ?, ?)").run(42, "Watching", 3, "2026-12-11");
	const database = drizzle(sqlite, { schema });
	fixtures.push({ sqlite, root });
	return { database, sqlite, root, folder };
}

afterEach(() => {
	for (const fixture of fixtures.splice(0)) {
		fixture.sqlite.close();
		rmSync(fixture.root, { recursive: true, force: true });
	}
});

describe("indexManualEpisode", () => {
	test("migrates existing indexed files as automatically matched", () => {
		const sqlite = new Database(":memory:");
		try {
			sqlite.exec(`
				create table episode_file (
					id text primary key,
					anime_id integer not null,
					episode integer not null,
					path text not null,
					size integer not null,
					created_at text not null
				);
				insert into episode_file values ('old', 42, 1, '/anime/episode.mkv', 10, '2026-12-01');
			`);
			sqlite.exec(readFileSync(new URL("../../drizzle/0002_special_zombie.sql", import.meta.url), "utf8"));

			expect(sqlite.prepare("select manual from episode_file where id = 'old'").get()).toEqual({ manual: 0 });
		} finally {
			sqlite.close();
		}
	});

	test("indexes the selected episode and leaves list status, progress, and update date untouched", () => {
		const fixture = createFixture();
		const path = join(fixture.folder, "mismatched-name.mkv");
		writeFileSync(path, "video");
		fixture.sqlite.prepare("insert into episode_file (id, anime_id, episode, path, size, created_at) values (?, ?, ?, ?, ?, ?)").run("existing", 42, 2, path, 1, "2026-12-01");
		const before = fixture.sqlite.prepare("select status, episodes_watched, last_updated from list_entry where anime_id = ?").get(42);

		indexManualEpisode(fixture.database, { animeId: 42, episode: 7, path }, [fixture.root]);

		expect(
			fixture.database.select({ animeId: episodeFile.animeId, episode: episodeFile.episode, path: episodeFile.path, manual: episodeFile.manual }).from(episodeFile).all(),
		).toEqual([{ animeId: 42, episode: 7, path, manual: true }]);
		expect(fixture.sqlite.prepare("select status, episodes_watched, last_updated from list_entry where anime_id = ?").get(42)).toEqual(before);
	});

	test("rejects files outside the assigned anime folder", () => {
		const fixture = createFixture();
		const otherFolder = join(fixture.root, "Other Anime");
		mkdirSync(otherFolder);
		const path = join(otherFolder, "episode.mkv");
		writeFileSync(path, "video");

		expect(() => indexManualEpisode(fixture.database, { animeId: 42, episode: 1, path }, [fixture.root])).toThrow("Selected file must be inside the anime folder");
	});

	test("rejects files that are not videos", () => {
		const fixture = createFixture();
		const path = join(fixture.folder, "notes.txt");
		writeFileSync(path, "not a video");

		expect(() => indexManualEpisode(fixture.database, { animeId: 42, episode: 1, path }, [fixture.root])).toThrow("Selected file must be a video");
	});
});
