import { DiscordAPIError, HTTPError } from '@discordjs/rest';
import { Transformer } from '@napi-rs/image';
import { Result, err, ok } from '@sapphire/result';
import { isNullish, isNullishOrEmpty, isNullishOrZero, tryParseURL, type Nullish } from '@sapphire/utilities';
import { Command, RegisterCommand } from '@skyra/http-framework';
import {
	applyLocalizedBuilder,
	createSelectMenuChoiceName,
	getSupportedLanguageT,
	getSupportedUserLanguageT,
	type LocaleKey
} from '@skyra/http-framework-i18n';
import { safeTimedFetch, type FetchResult } from '@skyra/safe-fetch';
import {
	ApplicationIntegrationType,
	InteractionContextType,
	MessageFlags,
	PermissionFlagsBits,
	RESTJSONErrorCodes,
	Routes,
	type APIAttachment,
	type RESTPostAPIGuildEmojiJSONBody,
	type RESTPostAPIGuildEmojiResult,
	type Snowflake
} from 'discord-api-types/v10';
import { bitHas } from '#lib/common/bits';
import {
	EmojiSource,
	getDiscordEmojiData,
	getDiscordEmojiUrl,
	getEmojiId,
	getEmojiUrl,
	getSanitizedEmojiName,
	type DiscordEmoji
} from '#lib/utilities/emoji';

@RegisterCommand((builder) =>
	applyLocalizedBuilder(builder, 'commands/createEmoji:name', 'commands/createEmoji:description')
		.addStringOption((builder) => applyLocalizedBuilder(builder, 'commands/createEmoji:optionsEmoji'))
		.addAttachmentOption((builder) => applyLocalizedBuilder(builder, 'commands/createEmoji:optionsFile'))
		.addStringOption((builder) => applyLocalizedBuilder(builder, 'commands/createEmoji:optionsName'))
		.addStringOption((builder) =>
			applyLocalizedBuilder(builder, 'commands/emoji:optionsVariant').setChoices(
				createSelectMenuChoiceName('commands/emoji:optionsVariantApple', { value: EmojiSource.Apple }),
				createSelectMenuChoiceName('commands/emoji:optionsVariantFacebook', { value: EmojiSource.Facebook }),
				createSelectMenuChoiceName('commands/emoji:optionsVariantGoogle', { value: EmojiSource.Google }),
				createSelectMenuChoiceName('commands/emoji:optionsVariantMicrosoft', { value: EmojiSource.Microsoft }),
				createSelectMenuChoiceName('commands/emoji:optionsVariantMicrosoftFluent', { value: EmojiSource.MicrosoftFluent }),
				createSelectMenuChoiceName('commands/emoji:optionsVariantSamsung', { value: EmojiSource.Samsung }),
				createSelectMenuChoiceName('commands/emoji:optionsVariantTwitter', { value: EmojiSource.Twitter }),
				createSelectMenuChoiceName('commands/emoji:optionsVariantWhatsApp', { value: EmojiSource.WhatsApp })
			)
		)
		.setIntegrationTypes(ApplicationIntegrationType.GuildInstall)
		.setContexts(InteractionContextType.Guild)
		.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuildExpressions)
)
export class UserCommand extends Command {
	private readonly SnowflakeRegExp = /^\d{17,20}$/;
	private readonly UrlPathNameRegExp = /^\/emojis\/(\d{17,20})\.(?:webp|png|gif|jpe?g)$/;

	public override chatInputRun(interaction: Command.ChatInputInteraction, args: Options) {
		if (!bitHas(interaction.applicationPermissions ?? 0n, PermissionFlagsBits.ManageGuildExpressions)) {
			const content = getSupportedUserLanguageT(interaction)('commands/createEmoji:missingPermissions');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		if (args.name && !UserCommand.NameValidatorRegExp.test(args.name)) {
			const content = getSupportedUserLanguageT(interaction)('commands/createEmoji:invalidName');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		// !Emoji:
		if (isNullish(args.emoji)) {
			// !Emoji && !File:
			if (isNullish(args.file)) {
				const content = getSupportedUserLanguageT(interaction)('commands/createEmoji:none');
				return interaction.reply({ content, flags: MessageFlags.Ephemeral });
			}

			// !Emoji && File:
			return this.uploadFile(interaction, args.file, args.name);
		}

		// Emoji && !File:
		if (isNullish(args.file)) return this.uploadEmoji(interaction, args.emoji, args.name, args.variant);

		// Emoji && File
		const content = getSupportedUserLanguageT(interaction)('commands/createEmoji:duplicated');
		return interaction.reply({ content, flags: MessageFlags.Ephemeral });
	}

	private uploadEmoji(interaction: Command.ChatInputInteraction, emoji: string, name?: string, variant?: EmojiSource) {
		// Upload by snowflake:
		if (this.SnowflakeRegExp.test(emoji)) return this.uploadDiscordEmojiId(interaction, emoji, name);

		// Upload by URL:
		const url = tryParseURL(emoji);
		if (url !== null) return this.uploadURL(interaction, url, name);

		const data = getDiscordEmojiData(emoji);
		return isNullish(data) ? this.uploadBuiltInEmoji(interaction, emoji, name, variant) : this.uploadDiscordEmoji(interaction, data, name);
	}

	private uploadURL(interaction: Command.ChatInputInteraction, url: URL, name?: string) {
		let result: RegExpExecArray | null;
		// If the URL is not from Discord's CDN, or the pathname does not match the emoji pattern, error:
		if (url.host !== 'cdn.discordapp.com' || (result = this.UrlPathNameRegExp.exec(url.pathname)) === null) {
			const content = getSupportedUserLanguageT(interaction)('commands/createEmoji:invalidDiscordURL');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		return this.uploadDiscordEmojiId(interaction, result[1], name);
	}

	private uploadBuiltInEmoji(interaction: Command.ChatInputInteraction, emoji: string, name?: string, variant?: EmojiSource) {
		const id = getEmojiId(emoji);
		const url = getEmojiUrl(id, variant ?? EmojiSource.Twitter);
		if (isNullishOrEmpty(url)) {
			const content = getSupportedUserLanguageT(interaction)('commands/emoji:invalidEmoji');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		name ??= getSanitizedEmojiName(id)!;
		if (name.length > 32) name = name.slice(0, 32);
		return this.sharedUpload(interaction, name, [url]);
	}

	private uploadDiscordEmojiId(interaction: Command.ChatInputInteraction, id: Snowflake, name?: string) {
		// Try to download an animated emoji, if it fails (code 415), try to download a non-animated one:
		return this.sharedUpload(interaction, name ?? id, [
			getDiscordEmojiUrl({ id, name: '', animated: true }),
			getDiscordEmojiUrl({ id, name: '', animated: false })
		]);
	}

	private uploadDiscordEmoji(interaction: Command.ChatInputInteraction, emoji: DiscordEmoji, name?: string) {
		return this.sharedUpload(interaction, name ?? emoji.name.replace(/~\d+/, ''), [getDiscordEmojiUrl(emoji)]);
	}

	private uploadFile(interaction: Command.ChatInputInteraction, file: APIAttachment, name?: string) {
		if (isNullishOrZero(file.width) || isNullishOrZero(file.height)) {
			const content = getSupportedUserLanguageT(interaction)('commands/createEmoji:notAnImage');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		return this.sharedUpload(interaction, this.sanitizeName(name ?? file.filename), [this.getOptimalUrl(file)]);
	}

	private async sharedUpload(interaction: Command.ChatInputInteraction, name: string, urls: readonly string[]) {
		const deferred = await interaction.defer({ flags: MessageFlags.Ephemeral }).unwrap();

		// Iterate over the possible URLs until it finds a valid emoji:
		let downloadResult!: FetchResult<Response>;
		for (const url of urls) {
			downloadResult = await safeTimedFetch(url, 5000);
			if (downloadResult.isOk()) break;
		}

		if (downloadResult.isErr()) {
			const content = getSupportedUserLanguageT(interaction)('commands/createEmoji:failedToDownload');
			return deferred.update({ content });
		}

		const response = downloadResult.unwrap();
		const contentTypeResult = this.parseContentLength(response.headers.get('Content-Length')) //
			.andThen(() => this.parseContentType(response.headers.get('Content-Type')));
		if (contentTypeResult.isErr()) {
			const content = getSupportedUserLanguageT(interaction)(contentTypeResult.unwrapErr());
			return deferred.update({ content });
		}

		const imageResult = await this.maybeCompressImage(Buffer.from(await response.arrayBuffer()), contentTypeResult.unwrap());
		const content = await imageResult.match({
			ok: (data) => this.performUpload(interaction, data.image, name, data.contentType),
			err: (error) => getSupportedUserLanguageT(interaction)(error)
		});
		return deferred.update({ content });
	}

	private async performUpload(interaction: Command.ChatInputInteraction, buffer: Buffer, name: string, contentType: string) {
		const body: RESTPostAPIGuildEmojiJSONBody = {
			name,
			image: `data:${contentType};base64,${buffer.toString('base64')}`
		};
		const reason = getSupportedLanguageT(interaction)('commands/createEmoji:uploadedBy', { user: interaction.member!.user });
		const uploadResult = await Result.fromAsync(
			() => this.container.rest.post(Routes.guildEmojis(interaction.guild_id!), { body, reason }) as Promise<RESTPostAPIGuildEmojiResult>
		);

		return uploadResult
			.map((data) => `<${data.animated ? 'a' : ''}:${data.name}:${data.id}>`)
			.match({
				ok: (emoji) => getSupportedUserLanguageT(interaction)('commands/createEmoji:uploaded', { emoji }),
				err: (error) => this.getUploadError(interaction, error)
			});
	}

	private getUploadError(interaction: Command.ChatInputInteraction, error: unknown) {
		if (error instanceof HTTPError) {
			this.container.logger.error(error);
			return getSupportedUserLanguageT(interaction)('commands/createEmoji:failedToUploadDiscordDown');
		}

		if (error instanceof DiscordAPIError) {
			switch (error.code as number) {
				case RESTJSONErrorCodes.MissingPermissions:
					return getSupportedUserLanguageT(interaction)('commands/createEmoji:failedToUploadMissingPermissions');
				case RESTJSONErrorCodes.InvalidFormBodyOrContentType:
					return getSupportedUserLanguageT(interaction)('commands/createEmoji:failedToUploadInvalidBody');
				case RESTJSONErrorCodes.MaximumNumberOfEmojisReached:
					return getSupportedUserLanguageT(interaction)('commands/createEmoji:failedToUploadMaximumEmojis');
				case RESTJSONErrorCodes.MaximumNumberOfAnimatedEmojisReached:
					return getSupportedUserLanguageT(interaction)('commands/createEmoji:failedToUploadMaximumAnimatedEmojis');
			}
		}

		this.container.logger.error(error);
		return getSupportedUserLanguageT(interaction)('commands/createEmoji:failedToUpload');
	}

	private sanitizeName(name: string) {
		return name.split('.', 1)[0].replaceAll(/[^\w]/g, '_').padEnd(2, '_').slice(0, 32);
	}

	private getOptimalUrl(file: NonNullable<Options['file']>) {
		const width = file.width!;
		const height = file.height!;

		if (width <= 128 && height <= 128) return file.url;

		const url = new URL(file.url);
		if (width === height) {
			url.searchParams.append('width', '128');
			url.searchParams.append('height', '128');
		} else if (width > height) {
			url.searchParams.append('width', '128');
			url.searchParams.append('height', Math.ceil((height * 128) / width).toString());
		} else {
			url.searchParams.append('width', Math.ceil((width * 128) / height).toString());
			url.searchParams.append('height', '128');
		}

		return url.href;
	}

	private parseContentLength(size: string | Nullish): Result<number, LocaleKey> {
		// Edge case (should never happen): error on missing Content-Length:
		if (isNullishOrEmpty(size)) return err('commands/createEmoji:contentLengthMissing');

		const parsed = Number(size);

		// Edge case (should never happen): error on invalid (NaN, non-integer, negative) Content-Length:
		if (!Number.isSafeInteger(parsed) || parsed < 0) return err('commands/createEmoji:contentLengthInvalid');

		return ok(parsed);
	}

	private parseContentType(type: string | Nullish): Result<ContentType, LocaleKey> {
		// Edge case (should never happen): error on missing Content-Type:
		if (isNullishOrEmpty(type)) return err('commands/createEmoji:contentTypeMissing');

		switch (type) {
			case 'image/png':
			case 'image/jpg':
			case 'image/jpeg':
			case 'image/gif':
			case 'image/webp':
				return ok(type as ContentType);
		}

		return err('commands/createEmoji:contentTypeUnsupported');
	}

	private async maybeCompressImage(
		original: Buffer,
		contentType: ContentType
	): Promise<Result<{ image: Buffer; contentType: ContentType }, LocaleKey>> {
		if (original.byteLength <= UserCommand.MaximumUploadSize) return ok({ image: original, contentType });
		if (contentType === 'image/gif') return err('commands/createEmoji:contentLengthTooBig');

		const image = await new Transformer(original).fastResize({ width: 128, height: 128, fit: 2 }).webp(100);
		return image.byteLength > UserCommand.MaximumUploadSize
			? err('commands/createEmoji:contentLengthTooBig')
			: ok({ image, contentType: 'image/webp' });
	}

	private static readonly NameValidatorRegExp = /^\w{2,32}$/;
	private static readonly MaximumUploadSize = 256 * 1024;
}

interface Options {
	emoji: string;
	file?: APIAttachment;
	name?: string;
	variant?: EmojiSource;
}

type ContentType = 'image/png' | 'image/jpg' | 'image/jpeg' | 'image/gif' | 'image/webp';
