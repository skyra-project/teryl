import { EmbedBuilder, userMention } from '@discordjs/builders';
import type { Tag } from '@prisma/client';
import { isNullish } from '@sapphire/utilities';
import { Command, RegisterCommand, type AutocompleteInteractionArguments, type TransformedArguments } from '@skyra/http-framework';
import { applyLocalizedBuilder, getSupportedLanguageT, getSupportedUserLanguageT } from '@skyra/http-framework-i18n';
import { ApplicationIntegrationType, InteractionContextType, MessageFlags, type APIAllowedMentions } from 'discord-api-types/v10';
import { getTag, makeTagChoices, searchTag } from '#lib/utilities/tags';

@RegisterCommand((builder) =>
	applyLocalizedBuilder(builder, 'commands/tag:name', 'commands/tag:description')
		.setIntegrationTypes(ApplicationIntegrationType.GuildInstall)
		.setContexts(InteractionContextType.Guild)
		.addStringOption((builder) => applyLocalizedBuilder(builder, 'commands/tag:optionsName').setAutocomplete(true).setRequired(true))
		.addBooleanOption((builder) => applyLocalizedBuilder(builder, 'commands/tag:optionsHide'))
		.addUserOption((builder) => applyLocalizedBuilder(builder, 'commands/tag:optionsTarget'))
)
export class UserCommand extends Command {
	public override async autocompleteRun(interaction: Command.AutocompleteInteraction, options: AutocompleteInteractionArguments<Options>) {
		const results = await searchTag(BigInt(interaction.guildId!), options.name);
		return interaction.reply({ choices: makeTagChoices(results) });
	}

	public override async chatInputRun(interaction: Command.ChatInputInteraction, options: Options) {
		const tag = await getTag(BigInt(interaction.guildId!), options.name);
		if (isNullish(tag)) {
			const content = getSupportedUserLanguageT(interaction)('commands/tag:unknown');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		const response = await interaction.reply({
			content: this.getContent(interaction, options, tag),
			embeds: this.getEmbeds(tag),
			flags: this.getFlags(options),
			allowed_mentions: this.getAllowedMentions(options)
		});

		// Increase the use count:
		await this.container.prisma.tag.update({ where: { id: tag.id }, data: { uses: { increment: 1 } }, include: null });
		return response;
	}

	private getContent(interaction: Command.ChatInputInteraction, options: Options, tag: Tag) {
		const hide = options.hide ?? false;
		if (options.target && !hide) {
			const header = getSupportedLanguageT(interaction)('commands/tag:target', { user: userMention(options.target.user.id) });
			return tag.embed ? header : `${header}\n${tag.content}`;
		}

		return tag.embed ? '' : tag.content;
	}

	private getEmbeds(tag: Tag) {
		return tag.embed ? [new EmbedBuilder().setColor(tag.embedColor).setDescription(tag.content).toJSON()] : undefined;
	}

	private getFlags(options: Options) {
		return options.hide === true ? MessageFlags.Ephemeral : undefined;
	}

	private getAllowedMentions(options: Options) {
		return { roles: [], users: options.target ? [options.target.user.id] : [] } satisfies APIAllowedMentions;
	}
}

interface Options {
	name: string;
	hide?: boolean;
	target?: TransformedArguments.User;
}
