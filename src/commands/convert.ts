import { isNullish } from '@sapphire/utilities';
import { Command, RegisterCommand, type AutocompleteInteractionArguments } from '@skyra/http-framework';
import { applyLocalizedBuilder, getSupportedUserLanguageT } from '@skyra/http-framework-i18n';
import { ApplicationIntegrationType, InteractionContextType, MessageFlags } from 'discord-api-types/v10';
import { BigDecimal } from '#lib/utilities/conversion/BigDecimal';
import { Units, renderUnit, sanitizeUnit, searchUnits } from '#lib/utilities/conversion/units';

@RegisterCommand((builder) =>
	applyLocalizedBuilder(builder, 'commands/convert:name', 'commands/convert:description') //
		.setIntegrationTypes(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)
		.setContexts(InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel)
		.addNumberOption((builder) => applyLocalizedBuilder(builder, 'commands/convert:amount').setRequired(true))
		.addStringOption((builder) =>
			applyLocalizedBuilder(builder, 'commands/convert:from').setAutocomplete(true).setRequired(true).setMaxLength(100)
		)
		.addStringOption((builder) => applyLocalizedBuilder(builder, 'commands/convert:to').setAutocomplete(true).setRequired(true).setMaxLength(100))
)
export class UserCommand extends Command {
	public override chatInputRun(interaction: Command.ChatInputInteraction, options: Options) {
		const from = Units.get(sanitizeUnit(options.from));
		if (isNullish(from)) {
			const content = getSupportedUserLanguageT(interaction)('commands/convert:unitNotSupported', { unit: options.from });
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		const to = Units.get(sanitizeUnit(options.to));
		if (isNullish(to)) {
			const content = getSupportedUserLanguageT(interaction)('commands/convert:unitNotSupported', { unit: options.to });
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		if (!from.types.some((type) => to.types.includes(type))) {
			const content = getSupportedUserLanguageT(interaction)('commands/convert:mismatchingTypes', { fromUnit: from.symbol, toUnit: to.symbol });
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		const fromValue = options.amount;
		const si = from.formulas.to(BigDecimal(fromValue));
		const toValue = Number(to.formulas.from(si));

		const t = getSupportedUserLanguageT(interaction);
		const content = getSupportedUserLanguageT(interaction)('commands/convert:result', {
			fromValue,
			fromUnitSymbol: from.symbol,
			fromUnitName: renderUnit(t, from),
			toValue,
			toUnitSymbol: to.symbol,
			toUnitName: renderUnit(t, to)
		});
		return interaction.reply({ content, flags: MessageFlags.Ephemeral });
	}

	public override autocompleteRun(
		interaction: Command.AutocompleteInteraction,
		options: AutocompleteInteractionArguments<Omit<Options, 'amount'>>
	) {
		const focusedOption = options[options.focused!];
		return interaction.reply({
			choices: searchUnits(focusedOption, interaction.locale).map((unit) => ({
				name: `${unit.value.symbol} (${renderUnit(getSupportedUserLanguageT(interaction), unit.value)})`,
				value: unit.value.symbol
			}))
		});
	}
}

interface Options {
	amount: number;
	from: string;
	to: string;
}
