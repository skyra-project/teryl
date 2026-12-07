import { EmbedBuilder } from '@discordjs/builders';
import { Command, RegisterCommand } from '@skyra/http-framework';
import { applyLocalizedBuilder, getSupportedLanguageT } from '@skyra/http-framework-i18n';
import { TwitchBrandingColor, TwitchLogoUrl, areTwitchClientCredentialsSet, fetchUserFollowage, fetchUsers } from '@skyra/twitch-helpers';
import { ApplicationIntegrationType, InteractionContextType, MessageFlags } from 'discord-api-types/v10';

@RegisterCommand((builder) =>
	applyLocalizedBuilder(builder, 'commands/twitch:name', 'commands/twitch:description') //
		.setIntegrationTypes(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)
		.setContexts(InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel)
		.addStringOption((builder) =>
			applyLocalizedBuilder(builder, 'commands/twitch:userOptionsName').setMinLength(2).setMaxLength(20).setRequired(true)
		)
)
export class UserCommand extends Command {
	public constructor(context: Command.LoaderContext) {
		super(context, { enabled: areTwitchClientCredentialsSet() });
	}

	public override async chatInputRun(interaction: Command.ChatInputInteraction, options: Options) {
		const t = getSupportedLanguageT(interaction);

		const users = await fetchUsers({ logins: [options.name] });
		if (users.isErr() || users.isOkAnd((value) => value.data.length === 0)) {
			const content = t('commands/twitch:userDoesNotExist');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		const [channel] = users.unwrap().data;
		const followage = await fetchUserFollowage('', channel.id);

		const titles = t('commands/twitch:userEmbedTitles', { returnObjects: true });

		const followers = t('commands/twitch:userEmbedFieldFollowers', { value: followage.match({ ok: (v) => v.total, err: () => 0 }) });
		const views = t('commands/twitch:userEmbedFieldViews', { value: channel.view_count });
		const partner = t(UserCommand.AffiliateTypes[channel.broadcaster_type]);
		const embed = new EmbedBuilder()
			.setColor(TwitchBrandingColor)
			.setAuthor({ name: channel.display_name, iconURL: TwitchLogoUrl, url: `https://twitch.tv/${channel.login}` })
			.setDescription(channel.description || null)
			.setThumbnail(channel.profile_image_url)
			.addFields(
				{ name: titles.followers, value: followers, inline: true },
				{ name: titles.views, value: views, inline: true },
				{ name: titles.partner, value: partner, inline: true }
			);

		return interaction.reply({ embeds: [embed.toJSON()], flags: MessageFlags.Ephemeral });
	}

	private static readonly AffiliateTypes = {
		affiliate: 'commands/twitch:userAffiliate',
		partner: 'commands/twitch:userPartner',
		'': 'commands/twitch:userNotAffiliated'
	} as const;
}

interface Options {
	name: string;
}
