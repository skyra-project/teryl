import { Command, RegisterCommand, RegisterMessageCommand, RegisterSubcommand, type TransformedArguments } from '@skyra/http-framework';
import { applyLocalizedBuilder, applyNameLocalizedBuilder, createSelectMenuChoiceName, getSupportedUserLanguageT } from '@skyra/http-framework-i18n';
import { ApplicationIntegrationType, InteractionContextType, MessageFlags } from 'discord-api-types/v10';
import {
	BidirectionalCategory,
	Class,
	SearchCategory,
	UnicodeBidirectionalCategoryKeyMapper,
	UnicodeClassKeyMapper,
	getSelectMenuComponents,
	getUnicodeInformationEmbeds,
	searchUnicode
} from '#lib/unicode';

@RegisterCommand((builder) =>
	applyLocalizedBuilder(builder, 'commands/unicode:name', 'commands/unicode:description') //
		.setIntegrationTypes(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)
		.setContexts(InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel)
)
export class UserCommand extends Command {
	@RegisterMessageCommand((builder) =>
		applyNameLocalizedBuilder(builder, 'commands/unicode:inspectMessageCharactersName') //
			.setIntegrationTypes(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)
			.setContexts(InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel)
	)
	public message(interaction: Command.MessageInteraction, options: TransformedArguments.Message) {
		return this.shared(interaction, options.message.content);
	}

	@RegisterSubcommand((builder) =>
		applyLocalizedBuilder(builder, 'commands/unicode:inspect') //
			.addStringOption((builder) => applyLocalizedBuilder(builder, 'commands/unicode:optionsCharacter').setRequired(true))
	)
	public inspect(interaction: Command.ChatInputInteraction, options: InspectOptions) {
		return this.shared(interaction, options.character);
	}

	@RegisterSubcommand((builder) =>
		applyLocalizedBuilder(builder, 'commands/unicode:search') //
			.addStringOption((builder) => applyLocalizedBuilder(builder, 'commands/unicode:optionsCharacter').setRequired(true).setAutocomplete(true))
			.addStringOption((builder) =>
				applyLocalizedBuilder(builder, 'commands/unicode:optionsCategory').setChoices(
					createSelectMenuChoiceName('commands/unicode:categoryControl', { value: 'Control' }),
					createSelectMenuChoiceName('commands/unicode:categoryFormat', { value: 'Format' }),
					createSelectMenuChoiceName('commands/unicode:categoryPrivateUse', { value: 'PrivateUse' }),
					createSelectMenuChoiceName('commands/unicode:categorySurrogate', { value: 'Surrogate' }),
					createSelectMenuChoiceName('commands/unicode:categoryLowercaseLetter', { value: 'LowercaseLetter' }),
					createSelectMenuChoiceName('commands/unicode:categoryModifierLetter', { value: 'ModifierLetter' }),
					createSelectMenuChoiceName('commands/unicode:categoryOtherLetter', { value: 'OtherLetter' }),
					createSelectMenuChoiceName('commands/unicode:categoryTitlecaseLetter', { value: 'TitlecaseLetter' }),
					createSelectMenuChoiceName('commands/unicode:categoryUppercaseLetter', { value: 'UppercaseLetter' }),
					createSelectMenuChoiceName('commands/unicode:categoryGroupMark', { value: 'Mark' }),
					createSelectMenuChoiceName('commands/unicode:categoryDecimalNumber', { value: 'DecimalNumber' }),
					createSelectMenuChoiceName('commands/unicode:categoryLetterNumber', { value: 'LetterNumber' }),
					createSelectMenuChoiceName('commands/unicode:categoryOtherNumber', { value: 'OtherNumber' }),
					createSelectMenuChoiceName('commands/unicode:categoryGroupPunctuation', { value: 'Punctuation' }),
					createSelectMenuChoiceName('commands/unicode:categoryCurrencySymbol', { value: 'CurrencySymbol' }),
					createSelectMenuChoiceName('commands/unicode:categoryModifierSymbol', { value: 'ModifierSymbol' }),
					createSelectMenuChoiceName('commands/unicode:categoryMathSymbol', { value: 'MathSymbol' }),
					createSelectMenuChoiceName('commands/unicode:categoryOtherSymbol', { value: 'OtherSymbol' }),
					createSelectMenuChoiceName('commands/unicode:categoryGroupSeparator', { value: 'Separator' })
				)
			)
			.addNumberOption((builder) =>
				applyLocalizedBuilder(builder, 'commands/unicode:optionsBidirectionalCategory').setChoices(
					...Object.entries(UnicodeBidirectionalCategoryKeyMapper) //
						.map(([key, value]) => createSelectMenuChoiceName(value, { value: Number(key) }))
				)
			)
			.addNumberOption((builder) =>
				applyLocalizedBuilder(builder, 'commands/unicode:optionsClass').setChoices(
					...Object.entries(UnicodeClassKeyMapper) //
						.map(([key, value]) => createSelectMenuChoiceName(value, { value: Number(key) }))
				)
			)
	)
	public search(interaction: Command.ChatInputInteraction, options: SearchOptions) {
		return this.shared(interaction, options.character);
	}

	public override async autocompleteRun(interaction: Command.AutocompleteInteraction, options: Command.AutocompleteArguments<SearchOptions>) {
		const entries = searchUnicode({
			character: options.character,
			category: options.category,
			bidirectionalCategory: options['bidirectional-category'],
			class: options.class
		});

		return interaction.reply({
			choices: entries.map((entry) => ({
				name: `${entry.score === 1 ? '⭐' : '📄'} ${entry.value.unicodeName || entry.value.name} (${String.fromCodePoint(entry.value.id)})`,
				value: String.fromCodePoint(entry.value.id)
			}))
		});
	}

	private shared(interaction: Command.ChatInputInteraction | Command.MessageInteraction, input: string) {
		const ids = [...input];
		const t = getSupportedUserLanguageT(interaction);
		const content = ids.length > 250 ? t('commands/unicode:tooManyCharacters') : '';
		const characters = ids.slice(0, 250);

		const components = characters.length > 10 ? getSelectMenuComponents(t, characters) : undefined;
		const embeds = getUnicodeInformationEmbeds(t, characters.slice(0, 10));
		return interaction.reply({ content, embeds, components, flags: MessageFlags.Ephemeral });
	}
}

interface InspectOptions {
	character: string;
}

interface SearchOptions {
	character: string;
	category?: keyof typeof SearchCategory;
	'bidirectional-category'?: BidirectionalCategory;
	class?: Class;
}
