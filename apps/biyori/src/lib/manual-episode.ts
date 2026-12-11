import { randomUUID } from "node:crypto";
import { statSync } from "node:fs";
import { extname, resolve } from "node:path";
import { pathUnderRoot, VIDEO_EXT } from "@biyori/recognition";
import { TRPCError } from "@trpc/server";
import { eq, sql } from "drizzle-orm";
import type { DatabaseClient } from "../main/db";
import { anime, episodeFile } from "../main/db/schema";
import { normalizeFolderPath, sameFolderPath } from "./folder-path";
import { isLibrarySeriesFolder } from "./library-folders";

type ManualEpisodeInput = {
	animeId: number;
	episode: number;
	path: string;
};

export function indexManualEpisode(database: DatabaseClient, input: ManualEpisodeInput, roots: readonly string[]): void {
	if (!Number.isSafeInteger(input.episode) || input.episode < 1) {
		throw new TRPCError({ code: "BAD_REQUEST", message: "Episode number must be a positive integer" });
	}

	const owner = database.select({ folder: anime.folder }).from(anime).where(eq(anime.id, input.animeId)).get();
	if (!owner) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Anime was not found" });
	}

	const folder = normalizeFolderPath(resolve(owner.folder));
	if (!isLibrarySeriesFolder(folder, roots)) {
		throw new TRPCError({ code: "BAD_REQUEST", message: "Anime does not have a folder inside a library root" });
	}

	const path = normalizeFolderPath(resolve(input.path));
	if (!pathUnderRoot(path, folder) || sameFolderPath(path, folder)) {
		throw new TRPCError({ code: "BAD_REQUEST", message: "Selected file must be inside the anime folder" });
	}
	if (!VIDEO_EXT.test(extname(path).slice(1))) {
		throw new TRPCError({ code: "BAD_REQUEST", message: "Selected file must be a video" });
	}

	let file: ReturnType<typeof statSync>;
	try {
		file = statSync(path);
	} catch {
		throw new TRPCError({ code: "BAD_REQUEST", message: "Selected video file does not exist" });
	}
	if (!file.isFile()) {
		throw new TRPCError({ code: "BAD_REQUEST", message: "Selected path is not a file" });
	}

	database
		.insert(episodeFile)
		.values({
			id: randomUUID(),
			animeId: input.animeId,
			episode: input.episode,
			path,
			size: file.size,
			manual: true,
			createdAt: new Date().toISOString(),
		})
		.onConflictDoUpdate({
			target: episodeFile.path,
			set: {
				animeId: input.animeId,
				episode: input.episode,
				size: file.size,
				manual: true,
			},
			setWhere: sql`${episodeFile.animeId} is not excluded.anime_id or ${episodeFile.episode} is not excluded.episode or ${episodeFile.size} is not excluded.size or ${episodeFile.manual} is not excluded.manual`,
		})
		.run();
}
