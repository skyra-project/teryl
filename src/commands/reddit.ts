import { inspect } from 'node:util';
import { inlineCode, unorderedList } from '@discordjs/builders';
import { Collection } from '@discordjs/collection';
import { err, ok, type Result } from '@sapphire/result';
import { isNullish } from '@sapphire/utilities';
import { Command, RegisterCommand, RegisterSubcommand, type MakeArguments, type MessageResponseOptions } from '@skyra/http-framework';
import { applyLocalizedBuilder, getSupportedLanguageT, getSupportedUserLanguageT, type LocaleKey } from '@skyra/http-framework-i18n';
import { gray, red } from '@skyra/logger';
import {
	ForbiddenType,
	RedditParseException,
	fetchRedditPost,
	fetchRedditPosts,
	getRedditRedirectPostUrl,
	type CacheEntry,
	type CacheHit,
	type RedditError
} from '@skyra/reddit-helpers';
import { isAbortError, type FetchError } from '@skyra/safe-fetch';
import { ApplicationIntegrationType, InteractionContextType, MessageFlags } from 'discord-api-types/v10';
import { ansi8Foreground } from '#lib/common/ansi';
import { isNsfwChannel } from '#lib/utilities/discord-utilities';

@RegisterCommand((builder) =>
	applyLocalizedBuilder(builder, 'commands/reddit:name', 'commands/reddit:description') //
		.setIntegrationTypes(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)
		.setContexts(InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel)
)
export class UserCommand extends Command {
	private readonly forbidden = new Collection<string, { type: ForbiddenType; reason: string }>();
	private readonly LogPrefix = ansi8Foreground(202, '[\uf281 REDDIT]');

	@RegisterSubcommand((builder) =>
		applyLocalizedBuilder(builder, 'commands/reddit:subreddit') //
			.addStringOption((builder) =>
				applyLocalizedBuilder(builder, 'commands/reddit:optionsReddit').setMinLength(3).setMaxLength(24).setRequired(true)
			)
	)
	public async subreddit(interaction: Command.ChatInputInteraction, args: SubredditOptions) {
		const name = UserCommand.SubRedditNameRegExp.exec(args.reddit.toLowerCase())?.[1];
		if (isNullish(name)) {
			const content = getSupportedUserLanguageT(interaction)('commands/reddit:invalidName');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		const forbidden = this.getGatedMessage(interaction, name);
		if (!isNullish(forbidden)) {
			return interaction.reply({ content: forbidden, flags: MessageFlags.Ephemeral });
		}

		const response = await fetchRedditPosts(name);
		const body = response.match({
			ok: (result) => this.handleOk(interaction, result),
			err: (error) => this.handleError(interaction, name, error)
		});
		return interaction.reply(body);
	}

	@RegisterSubcommand((builder) =>
		applyLocalizedBuilder(builder, 'commands/reddit:post') //
			.addStringOption((builder) => applyLocalizedBuilder(builder, 'commands/reddit:optionsPost').setMinLength(10).setRequired(true))
	)
	public async post(interaction: Command.ChatInputInteraction, args: PostOptions) {
		const url = UserCommand.PostShortLinkRegExp.test(args.post) //
			? ((await getRedditRedirectPostUrl(args.post)) ?? args.post)
			: args.post;

		const match = UserCommand.SubredditAndPostRegExp.exec(url)?.groups;
		if (isNullish(match)) {
			const content = getSupportedUserLanguageT(interaction)('commands/reddit:invalidPostLink', {
				formats: UserCommand.AllowedSubredditPostFormats
			});
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		const { subreddit: name, key } = match;
		const forbidden = this.getGatedMessage(interaction, name);
		if (!isNullish(forbidden)) {
			return interaction.reply({ content: forbidden, flags: MessageFlags.Ephemeral });
		}

		const response = await fetchRedditPost(name, key);
		const body = response.match({
			ok: (result) => this.handleOk(interaction, result),
			err: (error) => this.handleError(interaction, name, error)
		});
		return interaction.reply(body);
	}

	private handleOk(interaction: Command.ChatInputInteraction, result: CacheHit): MessageResponseOptions {
		const response = this.handleOkGetContent(interaction, result);
		return response.match({
			ok: (post) => ({
				content: getSupportedLanguageT(interaction)('commands/reddit:post', { ...post }),
				allowed_mentions: { roles: [], users: [] }
			}),
			err: (key) => ({ content: getSupportedUserLanguageT(interaction)(key), flags: MessageFlags.Ephemeral })
		});
	}

	private handleOkGetContent(interaction: Command.ChatInputInteraction, result: CacheHit): Result<CacheEntry, LocaleKey> {
		if (result.posts.length === 0) {
			return err(result.hasNsfl ? 'commands/reddit:allNsfl' : 'commands/reddit:noPosts');
		}

		const posts = result.hasNsfw && !isNsfwChannel(interaction.channel) ? result.posts.filter((post) => !post.nsfw) : result.posts;
		return posts.length === 0 ? err('commands/reddit:allNsfw') : ok(posts[Math.floor(Math.random() * posts.length)]);
	}

	private handleError(interaction: Command.ChatInputInteraction, reddit: string, error: FetchError | RedditParseException): MessageResponseOptions {
		return { content: this.handleErrorGetContent(interaction, reddit, error), flags: MessageFlags.Ephemeral };
	}

	private handleErrorGetContent(interaction: Command.ChatInputInteraction, reddit: string, error: FetchError | RedditParseException): string {
		if (isAbortError(error)) return getSupportedUserLanguageT(interaction)('commands/reddit:abortError');

		if (error instanceof RedditParseException) {
			return getSupportedUserLanguageT(interaction)('commands/reddit:parsePostException');
		}

		let errorBody: RedditError;
		try {
			errorBody = error.jsonBody as RedditError;
		} catch (parseError) {
			this.container.logger.error(`${this.LogPrefix} [${error.code}] ${error.url}\nBody: ${red(error.body)}\nError: ${inspect(parseError)}`);
			return getSupportedUserLanguageT(interaction)('commands/reddit:unknownError');
		}

		return this.handleRedditError(interaction, reddit, errorBody);
	}

	private handleRedditError(interaction: Command.ChatInputInteraction, reddit: string, errorBody: RedditError): string {
		switch (errorBody.error) {
			case 403: {
				if (errorBody.reason === 'private') return getSupportedUserLanguageT(interaction)('commands/reddit:unavailableErrorPrivate');
				if (errorBody.reason === 'gold_only') return getSupportedUserLanguageT(interaction)('commands/reddit:unavailableErrorGoldOnly');
				if (errorBody.reason === 'quarantined') {
					const reason = this.forbid(reddit, ForbiddenType.Quarantined, errorBody.quarantine_message);
					return getSupportedUserLanguageT(interaction)('commands/reddit:unavailableErrorQuarantined', { reason });
				}
				if (errorBody.reason === 'gated') {
					const reason = this.forbid(reddit, ForbiddenType.Quarantined, errorBody.interstitial_warning_message);
					return getSupportedUserLanguageT(interaction)('commands/reddit:unavailableErrorGated', { reason });
				}
				break;
			}
			case 404: {
				if (!Reflect.has(errorBody, 'reason')) {
					return getSupportedUserLanguageT(interaction)('commands/reddit:unavailableErrorNotFound');
				}
				if (Reflect.get(errorBody, 'reason') === 'banned') {
					return getSupportedUserLanguageT(interaction)('commands/reddit:unavailableErrorBanned');
				}
				break;
			}
			case 451: {
				return getSupportedUserLanguageT(interaction)('commands/reddit:unavailableForLegalReasons');
			}
			case 500: {
				return getSupportedUserLanguageT(interaction)('commands/reddit:unavailable');
			}
		}

		this.container.logger.error(`${this.LogPrefix} Unknown Error`, errorBody);
		return getSupportedUserLanguageT(interaction)('commands/reddit:unknownError');
	}

	private forbid(reddit: string, type: ForbiddenType, reason: string) {
		// Some messages send with 2 empty lines, where some *may* contain an empty whitespace.
		reason = reason.replaceAll(/(?:\s*\n){3,}/g, '\n\n');
		this.container.logger.info(`${this.LogPrefix} Forbidding ${red(reddit)}. Reason: ${gray(reason.replaceAll('\n', '\\n'))}`);
		this.forbidden.set(reddit, { type, reason });
		return reason;
	}

	private getGatedMessage(interaction: Command.ChatInputInteraction, name: string) {
		if (UserCommand.SubRedditBlockList.includes(name)) {
			return getSupportedUserLanguageT(interaction)('commands/reddit:banned');
		}

		const entry = this.forbidden.get(name);
		if (isNullish(entry)) return null;

		switch (entry.type) {
			case ForbiddenType.Quarantined:
				return getSupportedUserLanguageT(interaction)('commands/reddit:unavailableErrorQuarantined', { reason: entry.reason });
			case ForbiddenType.Gated:
				return getSupportedUserLanguageT(interaction)('commands/reddit:unavailableErrorGated', { reason: entry.reason });
		}
	}

	private static readonly SubRedditBlockList = ['nsfl', 'morbidreality', 'watchpeopledie', 'fiftyfifty', 'stikk'];

	/**
	 * @see {@link https://github.com/reddit-archive/reddit/blob/753b17407e9a9dca09558526805922de24133d53/r2/r2/models/subreddit.py#L392-L408}
	 * @see {@link https://github.com/reddit-archive/reddit/blob/753b17407e9a9dca09558526805922de24133d53/r2/r2/models/subreddit.py#L114}
	 *
	 * Allowed formats:
	 *
	 * - `{prefix}{subreddit}`
	 * - `https://www.reddit.com/r/{subreddit}`
	 *
	 * Being `{prefix}` either an empty string, `r/`, or `/r/`.
	 */
	private static readonly SubRedditNameRegExp = /(?:\/?r\/)?(?<subreddit>[a-zA-Z0-9]\w{2,20})$/;

	/**
	 * An alteration of {@link SubRedditNameRegExp} that also captures the post key. Allowed formats:
	 *
	 * - `{prefix}{subreddit}/comments/{code}`
	 * - `https://www.reddit.com/r/{subreddit}/comments/{code}/{name}`
	 *
	 * Being `{prefix}` either an empty string, `r/`, or `/r/`.
	 */
	private static readonly SubredditAndPostRegExp = /(?:\/?r\/)?(?<subreddit>[a-zA-Z0-9]\w{2,20})\/comments\/(?<key>[a-zA-Z0-9]{6,})/;

	/**
	 * A regex that matches when a post short link is provided. Allowed formats:
	 *
	 * - `{prefix}{subreddit}/s/{code}`
	 * - `https://www.reddit.com/r/{subreddit}/s/{code}`
	 *
	 * Being `{prefix}` either an empty string, `r/`, or `/r/`.
	 */
	private static readonly PostShortLinkRegExp = /(?:\/?r\/)?[a-zA-Z0-9]\w{2,20}\/s\/[a-zA-Z0-9]{6,}/;

	/**
	 * A formatted string that contains the allowed subreddit post formats.
	 */
	private static readonly AllowedSubredditPostFormats = unorderedList([
		inlineCode('https://www.reddit.com/r/{subreddit}/comments/{code}'),
		inlineCode('https://www.reddit.com/r/{subreddit}/s/{code}')
	]);
}

type SubredditOptions = MakeArguments<{
	reddit: 'string';
}>;

type PostOptions = MakeArguments<{
	post: 'string';
}>;
