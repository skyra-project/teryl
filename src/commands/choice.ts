import { Command, RegisterCommand } from '@skyra/http-framework';
import { applyLocalizedBuilder, getSupportedLanguageT, getSupportedUserLanguageT } from '@skyra/http-framework-i18n';
import { ApplicationIntegrationType, InteractionContextType, MessageFlags } from 'discord-api-types/v10';
import { escapeInlineCode } from '#lib/common/escape';

@RegisterCommand((builder) =>
	applyLocalizedBuilder(builder, 'commands/choice:name', 'commands/choice:description') //
		.setIntegrationTypes(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)
		.setContexts(InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel)
		.addStringOption((builder) => applyLocalizedBuilder(builder, 'commands/choice:optionsValues').setMinLength(3).setRequired(true))
)
export class UserCommand extends Command {
	public override chatInputRun(interaction: Command.ChatInputInteraction, args: Options) {
		const possibles = args.values
			.split(/[,|-]+/)
			.map((s) => s.trim())
			.filter((s) => s.length > 0);
		if (possibles.length === 1) {
			const content = getSupportedUserLanguageT(interaction)('commands/choice:tooFewOptions');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		if (possibles.length !== new Set(possibles).size) {
			const content = getSupportedUserLanguageT(interaction)('commands/choice:duplicatedOptions');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		const position = Math.floor(Math.random() * possibles.length);
		const content = getSupportedLanguageT(interaction)('commands/choice:result', { value: escapeInlineCode(possibles[position]) });
		return interaction.reply({ content });
	}
}

interface Options {
	values: string;
}
