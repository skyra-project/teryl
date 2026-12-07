import { Collection } from '@discordjs/collection';
import type { ReminderSubscription } from '@prisma/client';
import { AsyncQueue } from '@sapphire/async-queue';
import { isNullish } from '@sapphire/utilities';
import { InteractionHandler, type Interactions } from '@skyra/http-framework';
import { getSupportedLanguageT, getSupportedUserLanguageT, type LocaleKey } from '@skyra/http-framework-i18n';
import { MessageFlags, Routes, type APIActionRowComponent, type APIButtonComponentWithCustomId } from 'discord-api-types/v10';

export class UserHandler extends InteractionHandler {
	private readonly queues = new Collection<bigint, AsyncQueue>();

	public async run(interaction: Interactions.MessageComponentButton, [id]: [string]) {
		const reminder = await this.container.prisma.reminder.findFirst({
			where: { id },
			select: { id: true, userId: true, subscriptions: true }
		});
		if (isNullish(reminder)) {
			const content = getSupportedUserLanguageT(interaction)('interaction-handlers/reminders:invalidId');
			const result = await interaction.reply({ content, flags: MessageFlags.Ephemeral });
			if (result.isErr()) return result;
			return this.container.rest.delete(Routes.channelMessage(interaction.channel.id, interaction.message.id));
		}

		const { key, amount } = await this.getContentKey(interaction, reminder);
		const content = getSupportedUserLanguageT(interaction)(key);
		if (amount === null) return interaction.reply({ content, flags: MessageFlags.Ephemeral });

		const label = getSupportedLanguageT(interaction)('commands/reminders:subscribe', { amount });
		const row = interaction.message.components![0] as APIActionRowComponent<APIButtonComponentWithCustomId>;
		const component = { ...row.components[0], label } satisfies APIButtonComponentWithCustomId;
		const result = await interaction.update({ components: [{ ...row, components: [component] }] });
		if (result.isErr()) return result;
		return interaction.followup({ content, flags: MessageFlags.Ephemeral });
	}

	private async getContentKey(
		interaction: Interactions.MessageComponentButton,
		reminder: Reminder
	): Promise<{ key: LocaleKey; amount: number | null }> {
		const userId = BigInt(interaction.user.id);
		if (userId === reminder.userId) {
			return { key: 'interaction-handlers/reminders:owner', amount: null };
		}

		const guildId = BigInt(interaction.guildId!);
		const queue = this.queues.ensure(guildId, () => new AsyncQueue());

		try {
			await queue.wait();

			const amount = reminder.subscriptions.length;
			const subscription = reminder.subscriptions.find((subscription) => subscription.userId === userId);
			if (subscription) {
				await this.container.prisma.reminderSubscription.delete({ where: { id: subscription.id } });
				return { key: 'interaction-handlers/reminders:unsubscribed', amount: amount - 1 };
			}

			// Reached limit
			if (amount === 24) {
				return { key: 'interaction-handlers/reminders:reachedLimit', amount: null };
			}

			await this.container.prisma.reminderSubscription.create({ data: { reminderId: reminder.id, userId } });
			return { key: 'interaction-handlers/reminders:subscribed', amount: amount + 1 };
		} finally {
			queue.shift();

			// Clean-up keys
			if (queue.remaining === 0) {
				this.queues.delete(guildId);
			}
		}
	}
}

interface Reminder {
	id: string;
	userId: bigint;
	subscriptions: ReminderSubscription[];
}
