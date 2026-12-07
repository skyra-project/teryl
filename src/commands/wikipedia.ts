import { EmbedBuilder, hyperlink, inlineCode } from '@discordjs/builders';
import { Time } from '@sapphire/duration';
import { Result, err, ok } from '@sapphire/result';
import { isNullishOrEmpty } from '@sapphire/utilities';
import { Command, RegisterCommand, type AutocompleteInteractionArguments } from '@skyra/http-framework';
import { applyLocalizedBuilder, getSupportedLanguageT, getSupportedUserLanguageT, type LocaleKey } from '@skyra/http-framework-i18n';
import { Json, isAbortError, safeTimedFetch } from '@skyra/safe-fetch';
import { ApplicationIntegrationType, InteractionContextType, MessageFlags } from 'discord-api-types/v10';
import { BrandingColors } from '#lib/common/constants';

@RegisterCommand((builder) =>
	applyLocalizedBuilder(builder, 'commands/wikipedia:name', 'commands/wikipedia:description') //
		.setIntegrationTypes(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)
		.setContexts(InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel)
		.addStringOption((builder) => applyLocalizedBuilder(builder, 'commands/wikipedia:optionsInput').setAutocomplete(true).setRequired(true))
)
export class UserCommand extends Command {
	public override async autocompleteRun(interaction: Command.AutocompleteInteraction, options: AutocompleteInteractionArguments<Options>) {
		if (isNullishOrEmpty(options.input)) {
			return interaction.replyEmpty();
		}

		const data = await this.search(options.input);
		return interaction.reply({ choices: data.map((entry) => ({ name: entry, value: entry })) });
	}

	public override async chatInputRun(interaction: Command.ChatInputInteraction, options: Options) {
		const result = await this.query(options.input);
		if (result.isErr()) {
			const content = getSupportedUserLanguageT(interaction)(result.unwrapErr());
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		const data = result.unwrap();
		const embed = new EmbedBuilder() //
			.setColor(BrandingColors.Primary)
			.setTitle(data.title);
		if (data.type === QueryCacheType.Page) {
			embed.setURL(UserCommand.titleToUrl(data.title));
			// `extract` often has content, but for some pages such as
			// `Wikipedia:Sandbox`, it returns an empty string instead.
			if (!isNullishOrEmpty(data.extract)) embed.setDescription(data.extract);
		} else {
			const url = UserCommand.titleToUrl(data.title, data.iw);
			const link = hyperlink(inlineCode(`${data.iw}.wikipedia.org`), url);
			embed.setURL(url).setDescription(getSupportedLanguageT(interaction)('commands/wikipedia:interWiki', { link }));
		}

		return interaction.reply({ embeds: [embed.toJSON()] });
	}

	private async search(input: string): Promise<SearchCacheValue> {
		const key = `wiki:search:${input.toLowerCase()}`;
		const cached = await this.container.redis.get(key);
		if (!isNullishOrEmpty(cached)) return JSON.parse(cached);

		const url = new URL('https://en.wikipedia.org/w/api.php');
		url.searchParams.append('action', 'opensearch');
		url.searchParams.append('search', input);
		const result = await Json<SearchResult>(safeTimedFetch(url, Time.Second * 2));

		return result
			.map((results) => results[1])
			.inspectAsync((results) => this.container.redis.psetex(key, Time.Hour, JSON.stringify(results)))
			.then((result) => result.unwrapOr([]));
	}

	private async query(input: string): Promise<Result<QueryCacheValue, LocaleKey>> {
		const key = `wiki:query:${input}`;
		const cached = await this.container.redis.get(key);
		if (!isNullishOrEmpty(cached)) return ok(JSON.parse(cached));

		const url = new URL('https://en.wikipedia.org/w/api.php');
		url.searchParams.append('action', 'query');
		url.searchParams.append('format', 'json');
		url.searchParams.append('indexpageids', 'true');
		url.searchParams.append('redirects', 'true');
		url.searchParams.append('converttitles', 'true');
		url.searchParams.append('exlimit', '1');
		url.searchParams.append('titles', input);
		url.searchParams.append('prop', 'extracts');
		url.searchParams.append('explaintext', 'true');
		url.searchParams.append('exsectionformat', 'plain');
		url.searchParams.append('exchars', '300');

		const result = await Json<QueryResult>(safeTimedFetch(url, Time.Second * 2));
		const entry = result.match({
			ok: (value): Result<QueryCacheValue, LocaleKey> => {
				if (UserCommand.isPage(value.query)) {
					const page = value.query.pages[value.query.pageids[0]];
					return ok({ type: QueryCacheType.Page, id: page.pageid, title: page.title, extract: page.extract });
				}

				if (UserCommand.isMissing(value.query)) {
					return err('commands/wikipedia:noResults');
				}

				if (UserCommand.isInterWiki(value.query)) {
					const page = value.query.interwiki[0];
					return ok({ type: QueryCacheType.InterWiki, iw: page.iw, title: page.title });
				}

				this.container.logger.error('[Wikipedia] Unknown Response', value);
				return err('commands/wikipedia:unknownError');
			},
			err: (error): Result<QueryCacheValue, LocaleKey> => {
				if (isAbortError(error)) return err('commands/wikipedia:abortError');

				this.container.logger.error(error);
				return err('commands/wikipedia:unknownError');
			}
		});

		// Write only on success
		await entry.inspectAsync((value) => this.container.redis.psetex(key, Time.Hour, JSON.stringify(value)));
		return entry;
	}

	private static isPage(query: QueryResultQuery): query is QueryResultQueryPages {
		return 'pageids' in query && query.pageids[0] !== '-1';
	}

	private static isMissing(query: QueryResultQuery): query is QueryResultQueryMissing {
		return 'pageids' in query && query.pageids[0] === '-1';
	}

	private static isInterWiki(query: QueryResultQuery): query is QueryResultQueryInterWiki {
		return 'interwiki' in query;
	}

	private static titleToUrl(title: string, lang = 'en'): string {
		return `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`;
	}
}

interface Options {
	input: string;
}

type SearchCacheValue = readonly string[];
type QueryCacheValue = QueryCacheValuePage | QueryCacheValueInterWiki;
enum QueryCacheType {
	Page,
	InterWiki
}

interface QueryCacheValuePage {
	readonly type: QueryCacheType.Page;
	readonly id: number;
	readonly title: string;
	readonly extract: string;
}

interface QueryCacheValueInterWiki {
	readonly type: QueryCacheType.InterWiki;
	readonly iw: string;
	readonly title: string;
}

type SearchResult = [name: string, results: string[], _: ''[], links: string[]];

interface QueryResult {
	batchcomplete: '';
	query: QueryResultQuery;
}

type QueryResultQuery = QueryResultQueryPages | QueryResultQueryInterWiki | QueryResultQueryMissing;

interface QueryResultQueryPages {
	pageids: [`${bigint}`];
	pages: Record<`${bigint}`, { pageid: number; ns: 0; title: string; extract: string }>;
}

interface QueryResultQueryInterWiki {
	interwiki: QueryResultQueryInterWikiEntry[];
}

interface QueryResultQueryMissing {
	pageids: ['-1'];
	pages: Record<'-1', { ns: 0; title: string; missing: '' }>;
}

interface QueryResultQueryInterWikiEntry {
	iw: string;
	title: string;
}
