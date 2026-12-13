import { createHash } from "node:crypto";
import { z } from "zod";
import { json, list, number, object, post, request, text } from "./http.js";

const ugc = "/ugc/direct/standalonesite/";
const game = "/game/proxy/Game/";
const headers = {
	"x-language": "en",
	"x-channel-type": "2",
	"x-common-params": JSON.stringify({
		area_id: "global",
		game_id: "16",
		intl_game_id: "29080",
		language: "en",
		source: "pc_web",
		env: "prod",
		data_statistics_scene: "outer",
		data_statistics_client_type: "pc_web",
		data_statistics_lang: "en",
	}),
	Origin: "https://www.blablalink.com",
	Referer: "https://www.blablalink.com/",
};

const optNum = z.preprocess(
	(v) => (v == null || v === "" ? 0 : Number(v)),
	z.number(),
);
const optText = z.preprocess((v) => (v == null ? "" : String(v)), z.string());
const optBool = z.preprocess((v) => Boolean(v), z.boolean());
const optList = <T extends z.ZodTypeAny>(item: T) =>
	z.preprocess((v) => (Array.isArray(v) ? v : []), z.array(item));

const LARGE_PRIMES = [
	224737, 1000639, 2654435761, 2654435769, 1000621, 4294967291,
];

function djb2Mod(path: string, prime: number): number {
	let hash = prime;
	for (let i = 0; i < path.length; i++) {
		hash = ((hash * 33 + path.charCodeAt(i)) & 0xffffffff) >>> 0;
	}
	return hash;
}

export function obfuscateCdnPath(path: string): string {
	const clean = path.replace(/^\//, "");
	const md5hex = createHash("md5").update(clean).digest("hex");
	const segments = clean.split("/").filter(Boolean);
	for (let i = 0; i < segments.length; i++) {
		if (i === segments.length - 1) {
			const dotIdx = segments[i].lastIndexOf(".");
			const ext = dotIdx >= 0 ? segments[i].slice(dotIdx + 1) : "";
			segments[i] = `${md5hex}.${ext}`;
		} else {
			const prime = LARGE_PRIMES[i];
			const h = ((djb2Mod(clean, prime) % prime) + prime) % prime;
			const letters = String.fromCharCode(
				97 + (Math.floor(h / 26) % 26),
				97 + (h % 26),
			);
			const numbers = String(h % 99).padStart(2, "0");
			segments[i] = `${letters}-${numbers}`;
		}
	}
	return segments.join("/");
}

export class BlaBlaLinkError extends Error {
	constructor(
		public readonly code: number,
		public readonly msg: string,
	) {
		super(`BlaBlaLink returned ${code}`);
		this.name = "BlaBlaLinkError";
	}
}

export async function blablaOrNull<T>(call: Promise<T>): Promise<T | null> {
	try {
		return await call;
	} catch (error) {
		if (error instanceof BlaBlaLinkError) return null;
		throw error;
	}
}

export type Access = {
	intlOpenId: string;
	own?: string;
	usedFallback: boolean;
};

async function api<T>(
	path: string,
	body: object | null,
	type: z.ZodType<T>,
	access?: Access,
	privateRead = false,
) {
	async function send(cookie?: string) {
		const h = cookie ? { ...headers, Cookie: cookie } : headers;
		return json(
			`https://api.blablalink.com/api${path}`,
			object({
				code: number,
				msg: optText.optional(),
				data: z.unknown().optional(),
			}),
			body ? post(body, h) : { headers: h },
		);
	}
	if (privateRead && !access?.own) throw Error("Own authorization required");
	let result = await send(access?.own ?? process.env.BLABLALINK_COOKIE);
	if (
		result.code === 300001 &&
		access?.own &&
		!privateRead &&
		process.env.BLABLALINK_COOKIE
	) {
		access.usedFallback = true;
		access.own = undefined;
		result = await send(process.env.BLABLALINK_COOKIE);
	}
	if (result.code !== 0) {
		throw new BlaBlaLinkError(result.code, result.msg ?? "");
	}
	return type.parse(result.data);
}

const card = object({
	guild_id: text,
	guild_name: text,
	nikke_area_id: number,
	guild_level: number,
	guild_description: optText,
	guild_member_cnt: number,
	guild_member_max_cnt: optNum,
	guild_rank: optNum,
	guild_rank_num: optNum,
	guild_locale: optText,
	guild_activity: optNum,
	guild_entry_level: optNum,
	guild_join_type: optNum,
	custom_activity_requirements: optNum,
	custom_raid_requirements: optNum,
	ranking: optNum,
	ranking_percent: optNum,
	synchro_avg_level: optNum,
	synchro_median_level: optNum,
}).catchall(z.unknown());

const calendarCharacter = object({
	description: optText,
	name: optText,
	name_code: optText,
	resource_id: optText,
});

const calendarReward = object({
	module: optText.optional(),
	name: optText,
	resource_id: optText.optional(),
	reward_type: optText.optional(),
	skin_index: optText.optional(),
});

const calendarItem = object({
	arena_type: optText.optional(),
	banner: optText.optional(),
	characters: list(calendarCharacter).optional(),
	costume_index: optNum.optional(),
	costume_name: optText.optional(),
	description: optText,
	end_time: optText,
	name: optText,
	resource_id: optText.optional(),
	rewards: list(calendarReward).optional(),
	start_time: optText,
	theme_name: optText.optional(),
	type: optText,
}).catchall(z.unknown());

export type CalendarBannerItem = z.infer<typeof calendarItem>;
export type CalendarData = Awaited<ReturnType<typeof calendar>>;

export const calendar = () =>
	api(
		`${ugc}Dynamics/GetCalendarDetail`,
		{},
		z.record(
			z.string(),
			object({ items: list(calendarItem).nullish() })
				.catchall(z.unknown())
				.nullable(),
		),
	);

export const preview = (post_uuid: string) =>
	api(
		`${ugc}Dynamics/GetPost`,
		{ post_uuid, browse_post: 1, original_content: 0 },
		object({
			title: text,
			content_summary: text,
			pic_urls: list(text).default([]),
		}),
	);

const userInfo = object({
	id: optText,
	intl_openid: z.string(),
	username: optText,
	role_name: optText,
	area_id: optText,
	avatar: optText,
	cover_photo: optText,
	remark: optText,
	fans_num: optNum,
	follow_num: optNum,
	all_post_num: optNum,
	achieve_count: optNum,
	achievements: optList(object({ icon: optText, id: optText })),
}).catchall(z.unknown());

export type BlablaUserProfile = z.infer<typeof userInfo>;

export const profile = (intl_openid: string) =>
	api(
		`${ugc}User/GetUserProfile`,
		{ intl_openid },
		object({ info: userInfo.nullish() }),
	).then((res) => res.info ?? null);

export const search = (user_name: string, cursor = "", limit = 20) =>
	api(
		`${ugc}User/SearchUser`,
		{ user_name, next_page_cursor: cursor, limit },
		object({
			list: list(
				object({
					intl_openid: z.string(),
					username: optText,
					role_name: optText,
				}).catchall(z.unknown()),
			).default([]),
			page_info: object({
				is_finish: optBool,
				next_page_cursor: optText,
				previous_page_cursor: optText,
			})
				.nullish()
				.optional(),
		}),
	);

export interface GuildSearchOptions {
	keyword?: string;
	cursor?: string;
	nikke_area_id?: number;
	guild_rank?: number;
	synchro_avg_level_min?: number;
	synchro_avg_level_max?: number;
	ranking_percent_max?: number;
}

export type GuildCard = z.infer<typeof card>;

export const searchGuild = (input: string | GuildSearchOptions) => {
	const options: GuildSearchOptions =
		typeof input === "string" ? { keyword: input } : input;
	const body: Record<string, unknown> = {
		keyword: options.keyword ?? "",
		page_size: 25,
		cursor: options.cursor ?? "",
		guild_rank: options.guild_rank ?? -1,
		guild_rank_num: -1,
	};
	if (options.nikke_area_id !== undefined)
		body.nikke_area_id = options.nikke_area_id;
	if (options.synchro_avg_level_min !== undefined)
		body.synchro_avg_level_min = options.synchro_avg_level_min;
	if (options.synchro_avg_level_max !== undefined)
		body.synchro_avg_level_max = options.synchro_avg_level_max;
	if (options.ranking_percent_max !== undefined)
		body.ranking_percent_max = options.ranking_percent_max;
	return api(
		"/game/direct/Game/QueryGuildCardList",
		body,
		object({
			items: list(card).default([]),
			next_page_cursor: optText,
			prev_cursor: optText,
		}),
	);
};

export const role = (a: Access) =>
	api(
		"/game/proxy/Tools/GetUserSavedRoleInfo?uid=" +
			encodeURIComponent(a.intlOpenId),
		null,
		object({
			role_info: object({
				area_id: text,
				role_id: text,
				role_name: text,
			}).nullish(),
		}),
		a,
	);

const numeric = (a: Access) => a.intlOpenId.split("-").at(-1);
const target = (a: Access, area: string) => ({
	intl_open_id: numeric(a),
	nikke_area_id: area,
});

export const outpost = (a: Access, area: string) =>
	api(
		`${game}GetUserProfileOutpostInfo`,
		target(a, area),
		object({
			outpost_info: object({
				synchro_level: optNum,
				infra_core_level: optNum,
				outpost_battle_level: optNum,
				is_hide: z.boolean().optional(),
				jukebox_count: optNum,
				synchro_nonempty_slot_count: optNum,
				tactic_academy_class: optNum,
				tactic_academy_lesson: optNum,
				memorial_counts: optList(object({ category: optText, count: optNum })),
				recycle_room_researches: optList(
					object({ exp: optNum, lv: optNum, tid: optNum }),
				),
			}).catchall(z.unknown()),
		}),
		a,
	);

const character = object({
	name_code: number,
	lv: number,
	combat: number,
	core: number,
	grade: number,
	costume_id: optNum,
});

export type RosterCharacter = z.infer<typeof character>;

export const roster = (a: Access, area: string) =>
	api(
		`${game}GetUserCharacters`,
		target(a, area),
		object({ characters: optList(character) }),
		a,
	);

const characterDetailSchema = character
	.extend({
		arena_combat: optNum,
		skill1_lv: optNum,
		skill2_lv: optNum,
		ulti_skill_lv: optNum,
		harmony_cube_lv: optNum,
		harmony_cube_tid: optNum,
		arena_harmony_cube_lv: optNum,
		arena_harmony_cube_tid: optNum,
		attractive_lv: optNum,
		favorite_item_lv: optNum,
		favorite_item_tid: optNum,
		costume_tid: optNum,
		head_equip_tid: optNum,
		head_equip_lv: optNum,
		head_equip_tier: optNum,
		head_equip_option1_id: optNum,
		head_equip_option2_id: optNum,
		head_equip_option3_id: optNum,
		head_equip_corporation_type: optNum,
		torso_equip_tid: optNum,
		torso_equip_lv: optNum,
		torso_equip_tier: optNum,
		torso_equip_option1_id: optNum,
		torso_equip_option2_id: optNum,
		torso_equip_option3_id: optNum,
		torso_equip_corporation_type: optNum,
		arm_equip_tid: optNum,
		arm_equip_lv: optNum,
		arm_equip_tier: optNum,
		arm_equip_option1_id: optNum,
		arm_equip_option2_id: optNum,
		arm_equip_option3_id: optNum,
		arm_equip_corporation_type: optNum,
		leg_equip_tid: optNum,
		leg_equip_lv: optNum,
		leg_equip_tier: optNum,
		leg_equip_option1_id: optNum,
		leg_equip_option2_id: optNum,
		leg_equip_option3_id: optNum,
		leg_equip_corporation_type: optNum,
	})
	.catchall(z.unknown());

const stateEffectSchema = object({
	id: text,
	function_details: list(
		object({
			function_type: text,
			function_value: number,
			level: number,
		}).catchall(z.unknown()),
	).default([]),
}).catchall(z.unknown());

export type CharacterDetail = z.infer<typeof characterDetailSchema>;
export type StateEffect = z.infer<typeof stateEffectSchema>;

export const stats = (a: Access, area: string, code: number) =>
	api(
		`${game}GetUserCharacterDetails`,
		{
			intl_open_id: numeric(a),
			nikke_area_id: Number(area),
			name_codes: [code],
		},
		object({
			state_effects: list(stateEffectSchema).default([]),
			character_details: list(characterDetailSchema).default([]),
		}),
		a,
	);

export const guild = (a: Access, area: string) =>
	api(
		`${game}GetMyGuildInfo`,
		{ target_intl_open_id: numeric(a), target_nikke_area_id: area },
		object({ card: card.nullish() }),
		a,
	);

const guildDetailSchema = object({
	avg_level_rank: optNum,
	custom_activity_requirements: optNum,
	custom_raid_requirements: optNum,
	damage_rank: optNum,
	guild_activity: optNum,
	guild_description: optText,
	guild_entry_level: optNum,
	guild_icon: optNum,
	guild_id: optText,
	guild_join_type: optNum,
	guild_level: optNum,
	guild_locale: optText,
	guild_member_cnt: optNum,
	guild_member_max_cnt: optNum,
	guild_name: optText,
	guild_rank: optNum,
	member_type: z.preprocess((v) => (v == null ? -1 : Number(v)), z.number()),
	nikke_area_id: optNum,
	ranking: optNum,
	ranking_percent: optNum,
	synchro_level_distribution: list(
		object({ member_count: optNum, synchro_level: optNum }),
	).default([]),
	total_level_rank_info: object({
		level_rank: optNum,
		level_value: optNum,
	}).default({ level_rank: 0, level_value: 0 }),
}).catchall(z.unknown());

export type GuildDetail = z.infer<typeof guildDetailSchema>;

export const guildDetail = (
	guild_id: string,
	nikke_area_id: number,
	a?: Access,
) =>
	api(
		`${game}GetGuildDetail`,
		{ guild_id, nikke_area_id },
		object({ guild_detail: guildDetailSchema.nullish() }),
		a,
	);

export const members = (guild_id: string, nikke_area_id: number, a?: Access) =>
	api(
		`${game}GetGuildMembers`,
		{ guild_id, nikke_area_id },
		object({
			items: list(
				object({
					nickname: text,
					level: number,
					synchro_level: number,
				}).catchall(z.unknown()),
			).default([]),
		}),
		a,
	);

const raidSquadEntry = object({
	combat: optNum,
	costume_id: optNum,
	lv: optNum,
	slot: optNum,
	tid: optNum,
});

const raidParticipant = object({
	nickname: text,
	total_damage: optNum,
	boss_id: text,
	openid: text,
	name_localvalues: z.record(z.string(), text).optional(),
	day: optNum,
	step: optNum,
	difficulty: optNum,
	level: optNum,
	is_final_hit: z.boolean().optional(),
	squad: list(raidSquadEntry).default([]),
}).catchall(z.unknown());

export type RaidParticipant = z.infer<typeof raidParticipant>;

export const raid = (
	a: Access,
	guild_id: string,
	nikke_area_id: number,
	season_id?: string,
) =>
	api(
		game + (season_id ? "GetUnionRaidDataOfGuildSeason" : "GetUnionRaidData"),
		season_id
			? { guild_id, area_id: nikke_area_id, season_id }
			: { guild_id, nikke_area_id, intl_open_id: numeric(a) },
		object({
			participate_data: list(raidParticipant).default([]),
		}),
		a,
		!season_id,
	);

const raidBossInfo = object({
	boss_id: optText,
	current_hp: optText,
	max_hp: optText,
	name_localvalues: z.record(z.string(), text).optional(),
}).catchall(z.unknown());

const raidLevelInfoSchema = object({
	level_info: list(
		object({
			boss_info: list(raidBossInfo).default([]),
		}),
	).default([]),
}).catchall(z.unknown());

export type RaidLevelInfo = z.infer<typeof raidLevelInfoSchema>;

export const raidLevelInfo = (
	a: Access,
	guild_id: string,
	nikke_area_id: number,
	season_id?: string,
) =>
	api(
		game +
			(season_id
				? "GetUnionRaidLevelDataOfGuildSeason"
				: "GetUnionRaidLevelInfo"),
		season_id
			? { guild_id, area_id: nikke_area_id, season_id }
			: { guild_id, nikke_area_id, intl_open_id: numeric(a) },
		raidLevelInfoSchema,
		a,
		!season_id,
	);

const raidSeasonSchema = object({
	id: number,
	season_visible_date: optText,
	season_start_date: optText,
	season_end_date: optText,
	caculate_date: optText,
	start_ts: optNum,
	end_ts: optNum,
	caculate_ts: optNum,
}).catchall(z.unknown());

export type RaidSeason = z.infer<typeof raidSeasonSchema>;

export async function raidSeasons(): Promise<RaidSeason[]> {
	try {
		const url = `https://sg-tools-cdn.blablalink.com/${obfuscateCdnPath("raid/raid_list.json")}`;
		return await json(url, list(raidSeasonSchema));
	} catch {
		return [];
	}
}

const codes = object({
	cdk_redemption_list: list(
		object({
			cdk: text,
			status: z.union([z.boolean(), number]),
			display_time: optText.optional(),
			id: optText.optional(),
			intl_game_id: optText.optional(),
			valid_time_end: optText.optional(),
			valid_time_start: optText.optional(),
			timestamp: optText.optional(),
		}).catchall(z.unknown()),
	).default([]),
});

export type CdkItem = z.infer<typeof codes>["cdk_redemption_list"][number];

export const gifts = (a: Access, history = false) =>
	api(
		game + (history ? "GetCdkRedemptionHistory" : "GetCdkRedemption"),
		history ? { page_num: 1, page_size: 50 } : {},
		codes,
		a,
		true,
	);

export const redeem = (a: Access, cdkey: string) =>
	api(`${game}RecordCdkRedemption`, { cdkey }, z.unknown(), a, true);

export async function redeemResult(
	a: Access,
	cdkey: string,
): Promise<{ code: number; msg: string } | null> {
	if (!a.own) return null;
	try {
		const res = await json(
			`https://api.blablalink.com/api${game}RecordCdkRedemption`,
			object({ code: number, msg: optText }),
			post({ cdkey }, { ...headers, Cookie: a.own }),
		);
		return { code: res.code, msg: res.msg };
	} catch {
		return null;
	}
}

export async function basic(a: Access, area: string) {
	const schema = object({
		basic_info: object({
			nickname: optText,
			role_name: optText,
			lv: optNum,
			team_combat: optNum,
			character_count: optNum,
			character_costume_count: optNum,
			progress_hard_campaign: optNum,
			progress_normal_campaign: optNum,
			progress_tribe_tower: optNum,
			created_at: optText,
			last_action_at: optText,
			currencies: list(object({ type: optNum, value: optText })).default([]),
		}).catchall(z.unknown()),
	});
	for (let attempt = 0; attempt < 2; attempt++) {
		try {
			return await api(
				`${game}GetUserProfileBasicInfo`,
				target(a, area),
				schema,
				a,
			);
		} catch (err) {
			if (
				err instanceof BlaBlaLinkError &&
				err.code === 1300015 &&
				attempt === 0
			) {
				await new Promise((r) => setTimeout(r, 1500));
				continue;
			}
			throw err;
		}
	}
	throw new BlaBlaLinkError(1300015, "GetUserProfileBasicInfo retry exhausted");
}

export async function directory(id: string) {
	for (const region of ["29080", "29157"]) {
		const intl_openid = `${region}-${id}`;
		const value = await api(
			`${ugc}User/GetUserProfile`,
			{ intl_openid },
			object({ info: object({ intl_openid: z.string() }).nullish() }),
		).catch(() => null);
		if (value?.info?.intl_openid === intl_openid) return intl_openid;
	}
}

export const daily = (a: Access, area: string) =>
	api(
		`${game}GetUserDailyContentsProgress`,
		{ intl_open_id: numeric(a), nikke_area_id: Number(area) },
		object({
			daily_progress: list(
				object({
					daily_mission_received_points: optNum,
					weekly_mission_received_points: optNum,
					outpost_battle_storage_fullness: optNum,
					dispatch_completed_count: optNum,
					intercept_remaining_tickets: optNum,
					counsel_remaining_count: optNum,
					rookie_arena_remaining_count: optNum,
					special_arena_remaining_count: optNum,
					tower_daily_info_list: list(
						object({
							is_opened: optBool,
							remaining_count: optNum,
							type: optNum,
						}),
					).default([]),
				}).catchall(z.unknown()),
			).default([]),
		}),
		a,
	);
