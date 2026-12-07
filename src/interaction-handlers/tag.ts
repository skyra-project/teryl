import { inlineCode } from '@discordjs/builders';
import { Result } from '@sapphire/result';
import { isNullish } from '@sapphire/utilities';
import { InteractionHandler } from '@skyra/http-framework';
import { getSupportedUserLanguageT } from '@skyra/http-framework-i18n';
import { MessageFlags, type ModalSubmitActionRowComponent } from 'discord-api-types/v10';
import { getTag } from '#lib/utilities/tags';

export class UserHandler extends InteractionHandler {
	public async run(interaction: Interaction, parameters: Parameters) {
		const content = (interaction.data.components[0] as ModalSubmitActionRowComponent).components[0].value;
		const embed = parameters[1] === '1';
		const lengthLimit = embed ? 2048 : 2000;
		if ([...content].length > lengthLimit) {
			const content = getSupportedUserLanguageT(interaction)('commands/manage-tag:tooManyCharacters', { value: lengthLimit });
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		const embedColor = Number(parameters[2]);
		const name = parameters[3];
		const guildId = BigInt(interaction.guildId!);

		if (parameters[0] === 'add') {
			const result = await Result.fromAsync(this.container.prisma.tag.create({ data: { name, content, embed, embedColor, guildId } }));
			const key = result.isOk() ? 'commands/manage-tag:addSuccess' : 'commands/manage-tag:exists';
			return interaction.reply({
				content: getSupportedUserLanguageT(interaction)(key, { value: inlineCode(name) }),
				flags: MessageFlags.Ephemeral
			});
		}

		const nextName = parameters[4];
		if (name !== nextName) {
			const targetExisting = await getTag(guildId, nextName);
			if (!isNullish(targetExisting)) {
				return interaction.reply({
					content: getSupportedUserLanguageT(interaction)('commands/manage-tag:exists', { value: inlineCode(name) })
				});
			}
		}

		const result = await Result.fromAsync(
			this.container.prisma.tag.update({
				where: { name_guildId: { name, guildId } },
				data: { name: nextName, content, embed, embedColor }
			})
		);
		const key = result.isOk() ? 'commands/manage-tag:editSuccess' : 'commands/manage-tag:exists';
		return interaction.reply({
			content: getSupportedUserLanguageT(interaction)(key, { value: inlineCode(name) }),
			flags: MessageFlags.Ephemeral
		});
	}
}

type Interaction = InteractionHandler.ModalInteraction;
type Parameters =
	| [type: 'add', embed: `${0 | 1}`, embedColor: `${number}`, name: string]
	| [type: 'edit', embed: `${0 | 1}`, embedColor: `${number}`, name: string, nextName: string];
