import * as api from "./api.js";
import type { Access, GuildSearchOptions } from "./api.js";

export interface BlaBlaLinkClientOptions {
	/**
	 * Optional BlaBlaLink `Cookie` header string for authenticated endpoints
	 * (roster, character builds, currencies, union raid, CDK redemption).
	 */
	cookie?: string;
	/**
	 * Optional default `intl_openid` for account-scoped queries.
	 */
	intlOpenId?: string;
}

export class BlaBlaLinkClient {
	private cookie?: string;
	private defaultOpenId: string;

	constructor(options: BlaBlaLinkClientOptions = {}) {
		this.cookie = options.cookie;
		this.defaultOpenId = options.intlOpenId ?? "";
	}

	private access(intlOpenId?: string): Access {
		return {
			intlOpenId: intlOpenId ?? this.defaultOpenId,
			own: this.cookie,
			usedFallback: false,
		};
	}

	/** Search BlaBlaLink users by username (no cookie required). */
	searchUser(username: string, cursor = "", limit = 20) {
		return api.search(username, cursor, limit);
	}

	/** Fetch a user's public BlaBlaLink profile by `intl_openid`. */
	getProfile(intlOpenId = this.defaultOpenId) {
		return api.profile(intlOpenId);
	}

	/** Search Unions (guilds) by name or filter options. */
	searchGuild(input: string | GuildSearchOptions) {
		return api.searchGuild(input);
	}

	/** Fetch upcoming/current in-game banner calendar. */
	getCalendar() {
		return api.calendar();
	}

	/** Fetch a BlaBlaLink community post preview by UUID. */
	getPost(postUuid: string) {
		return api.preview(postUuid);
	}

	/** Fetch Union Raid season list. */
	getRaidSeasons() {
		return api.raidSeasons();
	}

	/** Fetch player game role & server (`area_id`). */
	getRole(intlOpenId?: string) {
		return api.role(this.access(intlOpenId));
	}

	/** Fetch Outpost Defense level & progression data. */
	getOutpost(areaId: string, intlOpenId?: string) {
		return api.outpost(this.access(intlOpenId), areaId);
	}

	/** Fetch owned NIKKE roster. */
	getRoster(areaId: string, intlOpenId?: string) {
		return api.roster(this.access(intlOpenId), areaId);
	}

	/** Fetch detailed NIKKE build (skills, Overload gear, cubes, Favorite Item). */
	getCharacterStats(areaId: string, nameCode: number, intlOpenId?: string) {
		return api.stats(this.access(intlOpenId), areaId, nameCode);
	}

	/** Fetch player's Union summary. */
	getGuild(areaId: string, intlOpenId?: string) {
		return api.guild(this.access(intlOpenId), areaId);
	}

	/** Fetch detailed Union info. */
	getGuildDetail(guildId: string, areaId: number, intlOpenId?: string) {
		return api.guildDetail(guildId, areaId, this.access(intlOpenId));
	}

	/** Fetch Union member list. */
	getGuildMembers(guildId: string, areaId: number, intlOpenId?: string) {
		return api.members(guildId, areaId, this.access(intlOpenId));
	}

	/** Fetch Union Raid participant logs. */
	getUnionRaid(
		guildId: string,
		areaId: number,
		seasonId?: string,
		intlOpenId?: string,
	) {
		return api.raid(this.access(intlOpenId), guildId, areaId, seasonId);
	}

	/** Fetch Union Raid boss/level breakdown. */
	getUnionRaidLevelInfo(
		guildId: string,
		areaId: number,
		seasonId?: string,
		intlOpenId?: string,
	) {
		return api.raidLevelInfo(
			this.access(intlOpenId),
			guildId,
			areaId,
			seasonId,
		);
	}

	/** Fetch CDK redemption list / history (requires cookie). */
	getGifts(history = false) {
		return api.gifts(this.access(), history);
	}

	/** Redeem a CDK code (requires cookie). */
	redeemCode(cdkey: string) {
		return api.redeemResult(this.access(), cdkey);
	}

	/** Fetch basic account overview (Gems, Vouchers, Mileage, Outpost, Campaign). */
	getBasicInfo(areaId: string, intlOpenId?: string) {
		return api.basic(this.access(intlOpenId), areaId);
	}

	/** Fetch daily check-in / mission status. */
	getDailyStatus(areaId: string, intlOpenId?: string) {
		return api.daily(this.access(intlOpenId), areaId);
	}
}
