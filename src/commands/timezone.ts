import { SlashCommandStringOption } from '@discordjs/builders';
import { Result } from '@sapphire/result';
import { isNullish } from '@sapphire/utilities';
import { Command, RegisterCommand, RegisterSubcommand, type AutocompleteInteractionArguments } from '@skyra/http-framework';
import { applyLocalizedBuilder, getSupportedUserLanguageName, getSupportedUserLanguageT } from '@skyra/http-framework-i18n';
import { ApplicationIntegrationType, InteractionContextType, MessageFlags } from 'discord-api-types/v10';
import { getTimeZone, MaximumLength, MinimumLength, searchTimeZone } from '#lib/utilities/tz';

@RegisterCommand((builder) =>
	applyLocalizedBuilder(builder, 'commands/timezone:name', 'commands/timezone:description') //
		.setIntegrationTypes(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)
		.setContexts(InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel)
)
export class UserCommand extends Command {
	public override async autocompleteRun(interaction: Command.AutocompleteInteraction, options: AutoCompleteOptions) {
		const entries = searchTimeZone(options.name);
		return interaction.reply({
			choices: entries.map((entry) => ({
				name: `${entry.score === 1 ? '⭐' : '📄'} ${entry.value.full}`,
				value: entry.value.name
			}))
		});
	}

	@RegisterSubcommand((builder) => applyLocalizedBuilder(builder, 'commands/timezone:use').addStringOption(createNameOption()))
	public async use(interaction: Command.ChatInputInteraction, options: Options) {
		const entry = getTimeZone(options.name);
		if (isNullish(entry)) {
			const content = getSupportedUserLanguageT(interaction)('commands/timezone:invalidTimeZone', { value: options.name });
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		const id = BigInt(interaction.user.id);
		const tz = entry.name;
		const result = await Result.fromAsync(
			this.container.prisma.user.upsert({
				where: { id },
				create: { id, tz },
				update: { tz }
			})
		);

		const key = result.isOk() ? 'commands/timezone:useSuccess' : 'commands/timezone:useFailure';
		const content = getSupportedUserLanguageT(interaction)(key, { value: tz });
		return interaction.reply({ content, flags: MessageFlags.Ephemeral });
	}

	@RegisterSubcommand((builder) => applyLocalizedBuilder(builder, 'commands/timezone:reset'))
	public async reset(interaction: Command.ChatInputInteraction) {
		const result = await Result.fromAsync(
			this.container.prisma.user.update({
				where: { id: BigInt(interaction.user.id) },
				data: { tz: null },
				select: null
			})
		);

		const key = result.isOk() ? 'commands/timezone:resetSuccess' : 'commands/timezone:resetFailure';
		const content = getSupportedUserLanguageT(interaction)(key);
		return interaction.reply({ content, flags: MessageFlags.Ephemeral });
	}

	@RegisterSubcommand((builder) => applyLocalizedBuilder(builder, 'commands/timezone:view').addStringOption(createNameOption()))
	public async view(interaction: Command.ChatInputInteraction, options: Options) {
		const entry = getTimeZone(options.name);
		if (isNullish(entry)) {
			const content = getSupportedUserLanguageT(interaction)('commands/timezone:invalidTimeZone', { value: options.name });
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		const dtf = new Intl.DateTimeFormat(getSupportedUserLanguageName(interaction), {
			timeZone: entry.name.replaceAll(' ', '_'),
			dateStyle: 'short',
			timeStyle: 'medium'
		});
		const content = getSupportedUserLanguageT(interaction)('commands/timezone:viewContent', { tz: entry.name, time: dtf.format() });
		return interaction.reply({ content, flags: MessageFlags.Ephemeral });
	}
}

function createNameOption() {
	return applyLocalizedBuilder(new SlashCommandStringOption(), 'commands/timezone:optionsName')
		.setMinLength(MinimumLength)
		.setMaxLength(MaximumLength)
		.setRequired(true)
		.setAutocomplete(true);
}

type AutoCompleteOptions = AutocompleteInteractionArguments<Options>;

interface Options {
	name: string;
}
